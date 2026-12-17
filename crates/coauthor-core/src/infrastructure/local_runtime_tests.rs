use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use serde_json::Value;

use super::*;

fn read_http_request(stream: &mut TcpStream) -> (String, Value) {
    stream
        .set_read_timeout(Some(Duration::from_secs(5)))
        .expect("read timeout");
    let mut raw = Vec::new();
    let mut buffer = [0u8; 4096];
    let mut header_end = None;
    let mut content_length = 0usize;
    loop {
        let read = stream.read(&mut buffer).expect("read request");
        if read == 0 {
            break;
        }
        raw.extend_from_slice(&buffer[..read]);
        if header_end.is_none()
            && let Some(position) = raw.windows(4).position(|window| window == b"\r\n\r\n")
        {
            header_end = Some(position + 4);
            let headers = String::from_utf8_lossy(&raw[..position]);
            for line in headers.lines() {
                if let Some((name, value)) = line.split_once(':')
                    && name.eq_ignore_ascii_case("content-length")
                {
                    content_length = value.trim().parse().unwrap_or(0);
                }
            }
        }
        if let Some(end) = header_end
            && raw.len() >= end + content_length
        {
            break;
        }
    }
    let end = header_end.unwrap_or(raw.len());
    let headers = String::from_utf8_lossy(&raw[..end]).to_string();
    let body = serde_json::from_slice::<Value>(&raw[end..]).unwrap_or(Value::Null);
    (headers, body)
}

fn spawn_server<F>(handler: F) -> (String, thread::JoinHandle<()>)
where
    F: FnOnce(&mut TcpStream) + Send + 'static,
{
    let listener = TcpListener::bind("127.0.0.1:0").expect("bind fake server");
    let address = listener.local_addr().expect("server address");
    let handle = thread::spawn(move || {
        let (mut stream, _) = listener.accept().expect("accept request");
        handler(&mut stream);
    });
    (format!("http://{address}/v1/chat/completions"), handle)
}

fn base_request(endpoint: String) -> LocalChatRequest {
    LocalChatRequest {
        endpoint,
        model: "qwen2.5:7b".to_string(),
        timeout_seconds: 5,
        max_output_tokens: 600,
        system: "System instructions.".to_string(),
        user: "<<<CONTEXT_DATA\nManuscript.\nCONTEXT_DATA>>>".to_string(),
    }
}

fn write_sse(stream: &mut TcpStream, data: &str) {
    let _ = stream.write_all(data.as_bytes());
    let _ = stream.flush();
}

#[test]
fn sends_request_shape_and_streams_sse_chunks() {
    let captured = Arc::new(Mutex::new(None));
    let server_capture = Arc::clone(&captured);
    let (endpoint, handle) = spawn_server(move |stream| {
        let (headers, body) = read_http_request(stream);
        *server_capture.lock().expect("capture") = Some((headers, body));
        write_sse(
            stream,
            "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\n\r\n",
        );
        write_sse(
            stream,
            "data: {\"choices\":[{\"delta\":{\"content\":\"One \"}}]}\n\n",
        );
        write_sse(
            stream,
            "data: {\"choices\":[{\"delta\":{\"content\":\"two.\"}}]}\n\n",
        );
        write_sse(stream, "data: [DONE]\n\n");
    });
    let request = base_request(endpoint);
    let cancel = AtomicBool::new(false);
    let mut deltas = Vec::new();
    let outcome = stream_local_draft(&request, &cancel, &mut |delta| {
        deltas.push(delta.to_string());
    })
    .expect("stream result");
    handle.join().expect("server join");
    assert_eq!(
        outcome,
        LocalStreamOutcome::Completed("One two.".to_string())
    );
    assert_eq!(deltas, vec!["One ", "two."]);

    let captured = captured.lock().expect("captured").take().expect("request");
    assert!(captured.0.contains("POST /v1/chat/completions HTTP/1.1"));
    assert_eq!(captured.1["model"], "qwen2.5:7b");
    assert_eq!(captured.1["stream"], true);
    assert_eq!(captured.1["max_tokens"], 600);
    assert_eq!(captured.1["reasoning_effort"], "none");
    assert_eq!(captured.1["messages"][0]["role"], "system");
    assert_eq!(captured.1["messages"][1]["role"], "user");
    assert!(
        captured.1["messages"][1]["content"]
            .as_str()
            .expect("user content")
            .contains("<<<CONTEXT_DATA")
    );
}

#[test]
fn supports_non_stream_json_responses() {
    let (endpoint, handle) = spawn_server(move |stream| {
        let _ = read_http_request(stream);
        let body = serde_json::json!({
            "choices": [{ "message": { "content": "A plain JSON draft." } }]
        })
        .to_string();
        write_sse(
            stream,
            &format!(
                "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len()
            ),
        );
    });
    let request = base_request(endpoint);
    let cancel = AtomicBool::new(false);
    let mut deltas = Vec::new();
    let outcome = stream_local_draft(&request, &cancel, &mut |delta| {
        deltas.push(delta.to_string());
    })
    .expect("stream result");
    handle.join().expect("server join");
    assert_eq!(
        outcome,
        LocalStreamOutcome::Completed("A plain JSON draft.".to_string())
    );
    assert_eq!(deltas, vec!["A plain JSON draft."]);
}

#[test]
fn cancellation_stops_after_the_current_chunk() {
    let (endpoint, handle) = spawn_server(move |stream| {
        let _ = read_http_request(stream);
        write_sse(
            stream,
            "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\n\r\n",
        );
        write_sse(
            stream,
            "data: {\"choices\":[{\"delta\":{\"content\":\"First\"}}]}\n\n",
        );
        thread::sleep(Duration::from_millis(30));
        write_sse(
            stream,
            "data: {\"choices\":[{\"delta\":{\"content\":\"Second\"}}]}\n\n",
        );
    });
    let request = base_request(endpoint);
    let cancel = AtomicBool::new(false);
    let mut deltas = Vec::new();
    let outcome = stream_local_draft(&request, &cancel, &mut |delta| {
        deltas.push(delta.to_string());
        cancel.store(true, Ordering::SeqCst);
    })
    .expect("stream result");
    handle.join().expect("server join");
    assert_eq!(outcome, LocalStreamOutcome::Cancelled);
    assert_eq!(deltas, vec!["First"]);
}

#[test]
fn timeout_returns_a_clear_error() {
    let (endpoint, handle) = spawn_server(move |stream| {
        let _ = read_http_request(stream);
        thread::sleep(Duration::from_millis(1200));
        let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n");
    });
    let mut request = base_request(endpoint);
    request.timeout_seconds = 1;
    let cancel = AtomicBool::new(false);
    let error = stream_local_draft(&request, &cancel, &mut |_| {}).expect_err("timeout");
    handle.join().expect("server join");
    assert_eq!(error.code, "timeout");
    assert!(error.message.contains("timeout"));
}

#[test]
fn rejects_non_loopback_endpoints_before_connecting() {
    let cancel = AtomicBool::new(false);
    let request = base_request("http://example.com/v1/chat/completions".to_string());
    let error = stream_local_draft(&request, &cancel, &mut |_| {}).expect_err("non-loopback");
    assert_eq!(error.code, "non_loopback_endpoint");

    let request = base_request("https://127.0.0.1:11434/v1/chat/completions".to_string());
    let error = stream_local_draft(&request, &cancel, &mut |_| {}).expect_err("https");
    assert_eq!(error.code, "non_loopback_endpoint");
}

#[test]
fn non_loopback_request_is_never_sent() {
    let listener = TcpListener::bind("127.0.0.2:0").expect("non-loopback test listener");
    listener
        .set_nonblocking(true)
        .expect("nonblocking listener");
    let address = listener.local_addr().expect("listener address");
    let request = base_request(format!("http://{address}/v1/chat/completions"));
    let cancel = AtomicBool::new(false);
    let error = stream_local_draft(&request, &cancel, &mut |_| {}).expect_err("non-loopback");
    assert_eq!(error.code, "non_loopback_endpoint");
    thread::sleep(Duration::from_millis(50));
    let result = listener.accept();
    assert!(
        matches!(result, Err(ref error) if error.kind() == std::io::ErrorKind::WouldBlock),
        "a non-loopback endpoint must not receive a request"
    );
}

#[test]
fn rejects_redirects_without_following_them() {
    let second_listener = TcpListener::bind("127.0.0.1:0").expect("second listener");
    second_listener
        .set_nonblocking(true)
        .expect("nonblocking listener");
    let second_address = second_listener.local_addr().expect("second address");
    let (endpoint, handle) = spawn_server(move |stream| {
        let _ = read_http_request(stream);
        write_sse(
            stream,
            &format!(
                "HTTP/1.1 302 Found\r\nLocation: http://{second_address}/v1/chat/completions\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
            ),
        );
    });
    let request = base_request(endpoint);
    let cancel = AtomicBool::new(false);
    let error = stream_local_draft(&request, &cancel, &mut |_| {}).expect_err("redirect");
    handle.join().expect("server join");
    assert_eq!(error.code, "redirect_rejected");
    thread::sleep(Duration::from_millis(50));
    let result = second_listener.accept();
    assert!(
        matches!(result, Err(ref error) if error.kind() == std::io::ErrorKind::WouldBlock),
        "redirect target must not be contacted"
    );
}

#[test]
fn rejects_oversized_responses() {
    let (endpoint, handle) = spawn_server(move |stream| {
        let _ = read_http_request(stream);
        write_sse(
            stream,
            "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\n\r\n",
        );
        let block = "x".repeat(5000);
        for _ in 0..10 {
            let line =
                format!("data: {{\"choices\":[{{\"delta\":{{\"content\":\"{block}\"}}}}]}}\n\n");
            if stream.write_all(line.as_bytes()).is_err() {
                break;
            }
            let _ = stream.flush();
        }
    });
    let request = base_request(endpoint);
    let cancel = AtomicBool::new(false);
    let error = stream_local_draft(&request, &cancel, &mut |_| {}).expect_err("oversized");
    handle.join().expect("server join");
    assert_eq!(error.code, "response_too_large");
}

#[test]
fn empty_response_reports_invalid_response() {
    let (endpoint, handle) = spawn_server(move |stream| {
        let _ = read_http_request(stream);
        write_sse(
            stream,
            "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\n\r\n",
        );
        write_sse(stream, "data: [DONE]\n\n");
    });
    let request = base_request(endpoint);
    let cancel = AtomicBool::new(false);
    let error = stream_local_draft(&request, &cancel, &mut |_| {}).expect_err("empty");
    handle.join().expect("server join");
    assert_eq!(error.code, "invalid_response");
    assert!(error.message.contains("model name"));
    assert!(!error.message.contains("hidden reasoning"));
    assert!(!error.message.contains("output token limit"));
}

#[test]
fn reasoning_only_response_reports_clear_error() {
    let (endpoint, handle) = spawn_server(move |stream| {
        let _ = read_http_request(stream);
        write_sse(
            stream,
            "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\n\r\n",
        );
        write_sse(
            stream,
            "data: {\"choices\":[{\"delta\":{\"content\":\"\",\"reasoning\":\"Thinking process\"}}]}\n\n",
        );
        write_sse(
            stream,
            "data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"length\"}]}\n\n",
        );
        write_sse(stream, "data: [DONE]\n\n");
    });
    let request = base_request(endpoint);
    let cancel = AtomicBool::new(false);
    let error = stream_local_draft(&request, &cancel, &mut |_| {}).expect_err("reasoning");
    handle.join().expect("server join");
    assert_eq!(error.code, "invalid_response");
    assert!(error.message.contains("hidden reasoning"));
    assert!(!error.message.contains("model name"));
    assert!(!error.message.contains("output token limit"));
}

#[test]
fn output_limit_before_text_reports_clear_error() {
    let (endpoint, handle) = spawn_server(move |stream| {
        let _ = read_http_request(stream);
        write_sse(
            stream,
            "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\n\r\n",
        );
        write_sse(
            stream,
            "data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"length\"}]}\n\n",
        );
        write_sse(stream, "data: [DONE]\n\n");
    });
    let request = base_request(endpoint);
    let cancel = AtomicBool::new(false);
    let error = stream_local_draft(&request, &cancel, &mut |_| {}).expect_err("length");
    handle.join().expect("server join");
    assert_eq!(error.code, "invalid_response");
    assert!(error.message.contains("output token limit"));
    assert!(!error.message.contains("model name"));
    assert!(!error.message.contains("hidden reasoning"));
}

#[test]
fn reasoning_only_json_response_reports_clear_error() {
    let (endpoint, handle) = spawn_server(move |stream| {
        let _ = read_http_request(stream);
        let body = serde_json::json!({
            "choices": [{
                "message": { "content": "", "reasoning": "Hidden thinking." },
                "finish_reason": "length"
            }]
        })
        .to_string();
        write_sse(
            stream,
            &format!(
                "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len()
            ),
        );
    });
    let request = base_request(endpoint);
    let cancel = AtomicBool::new(false);
    let error = stream_local_draft(&request, &cancel, &mut |_| {}).expect_err("reasoning json");
    handle.join().expect("server join");
    assert_eq!(error.code, "invalid_response");
    assert!(error.message.contains("hidden reasoning"));
    assert!(!error.message.contains("model name"));
}
