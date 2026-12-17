//! Loopback-only local model HTTP adapter.
//!
//! The adapter revalidates the endpoint, refuses redirects and proxies, bounds
//! the request and response, supports cancellation between stream chunks, and
//! never echoes response bodies in errors.

use std::io::{BufRead, BufReader, Read};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use serde_json::{Value, json};

use crate::domain::local_assistant::{
    LOCAL_ASSISTANT_MAX_RESPONSE_BYTES, LOCAL_ASSISTANT_MAX_RESPONSE_CHARS,
    validate_loopback_endpoint,
};

#[derive(Debug, Clone)]
pub struct LocalChatRequest {
    pub endpoint: String,
    pub model: String,
    pub timeout_seconds: u32,
    pub max_output_tokens: u32,
    pub system: String,
    pub user: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum LocalStreamOutcome {
    Completed(String),
    Cancelled,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LocalRuntimeError {
    pub code: &'static str,
    pub message: String,
}

impl LocalRuntimeError {
    fn new(code: &'static str, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
        }
    }
}

fn failure(
    code: &'static str,
    message: impl Into<String>,
) -> Result<LocalStreamOutcome, LocalRuntimeError> {
    Err(LocalRuntimeError::new(code, message))
}

fn is_cancelled(cancel: &AtomicBool) -> bool {
    cancel.load(Ordering::SeqCst)
}

fn extract_content(value: &Value) -> Option<String> {
    let choice = value.get("choices")?.get(0)?;
    if let Some(delta) = choice.get("delta").and_then(|delta| delta.get("content")) {
        return delta.as_str().map(ToString::to_string);
    }
    choice
        .get("message")
        .and_then(|message| message.get("content"))
        .and_then(Value::as_str)
        .map(ToString::to_string)
}

fn extract_reasoning(value: &Value) -> bool {
    let Some(choice) = value.get("choices").and_then(|choices| choices.get(0)) else {
        return false;
    };
    [choice.get("delta"), choice.get("message")]
        .into_iter()
        .flatten()
        .any(|holder| {
            ["reasoning", "reasoning_content"].into_iter().any(|key| {
                holder
                    .get(key)
                    .and_then(Value::as_str)
                    .is_some_and(|text| !text.trim().is_empty())
            })
        })
}

fn extract_finish_reason(value: &Value) -> Option<String> {
    value
        .get("choices")?
        .get(0)?
        .get("finish_reason")?
        .as_str()
        .map(ToString::to_string)
}

fn empty_content_error(collector: &ContentCollector<'_>) -> LocalRuntimeError {
    if collector.saw_reasoning {
        return LocalRuntimeError::new(
            "invalid_response",
            "The local model returned only hidden reasoning and no draft. Turn off thinking in the model or try a non-thinking model.",
        );
    }
    if collector.finish_reason.as_deref() == Some("length") {
        return LocalRuntimeError::new(
            "invalid_response",
            "The local model reached the output token limit before returning a draft. Increase Maximum output tokens or turn off thinking.",
        );
    }
    LocalRuntimeError::new(
        "invalid_response",
        "The local model returned no text. Check that the model name is correct.",
    )
}

fn content_limit_error() -> LocalRuntimeError {
    LocalRuntimeError::new(
        "response_too_large",
        format!(
            "The local model response exceeded the {LOCAL_ASSISTANT_MAX_RESPONSE_CHARS}-character limit. The draft was not kept."
        ),
    )
}

fn bytes_limit_error() -> LocalRuntimeError {
    LocalRuntimeError::new(
        "response_too_large",
        format!(
            "The local model response exceeded the {}-KiB limit. The draft was not kept.",
            LOCAL_ASSISTANT_MAX_RESPONSE_BYTES / 1024
        ),
    )
}

struct ContentCollector<'a> {
    cancel: &'a AtomicBool,
    on_delta: &'a mut dyn FnMut(&str),
    content: String,
    characters: usize,
    raw_bytes: usize,
    saw_reasoning: bool,
    finish_reason: Option<String>,
}

impl ContentCollector<'_> {
    fn push(&mut self, delta: &str) -> Result<bool, LocalRuntimeError> {
        if is_cancelled(self.cancel) {
            return Ok(false);
        }
        let additional = delta.chars().count();
        if self.characters.saturating_add(additional) > LOCAL_ASSISTANT_MAX_RESPONSE_CHARS {
            return Err(content_limit_error());
        }
        self.characters = self.characters.saturating_add(additional);
        self.content.push_str(delta);
        (self.on_delta)(delta);
        Ok(!is_cancelled(self.cancel))
    }

    fn account_raw(&mut self, bytes: usize) -> Result<(), LocalRuntimeError> {
        self.raw_bytes = self.raw_bytes.saturating_add(bytes);
        if self.raw_bytes > LOCAL_ASSISTANT_MAX_RESPONSE_BYTES {
            return Err(bytes_limit_error());
        }
        Ok(())
    }
}

fn parse_sse<R: Read>(
    reader: R,
    mut collector: ContentCollector<'_>,
) -> Result<LocalStreamOutcome, LocalRuntimeError> {
    let mut buffered = BufReader::new(reader.take((LOCAL_ASSISTANT_MAX_RESPONSE_BYTES + 1) as u64));
    let mut line = String::new();
    loop {
        if is_cancelled(collector.cancel) {
            return Ok(LocalStreamOutcome::Cancelled);
        }
        line.clear();
        let read = buffered
            .read_line(&mut line)
            .map_err(|error| map_transport_error(&error))?;
        if read == 0 {
            break;
        }
        collector.account_raw(read)?;
        let trimmed = line.trim_end_matches(['\r', '\n']);
        if trimmed.is_empty() || trimmed.starts_with(':') {
            continue;
        }
        let Some(data) = trimmed.strip_prefix("data:") else {
            continue;
        };
        let data = data.trim();
        if data.is_empty() {
            continue;
        }
        if data == "[DONE]" {
            break;
        }
        let Ok(value) = serde_json::from_str::<Value>(data) else {
            return failure(
                "invalid_response",
                "The local endpoint returned a response this app cannot read.",
            );
        };
        collector.saw_reasoning |= extract_reasoning(&value);
        if let Some(reason) = extract_finish_reason(&value) {
            collector.finish_reason = Some(reason);
        }
        if let Some(delta) = extract_content(&value)
            && !delta.is_empty()
            && !collector.push(&delta)?
        {
            return Ok(LocalStreamOutcome::Cancelled);
        }
    }
    if collector.content.trim().is_empty() {
        return Err(empty_content_error(&collector));
    }
    Ok(LocalStreamOutcome::Completed(collector.content))
}

fn parse_json_response<R: Read>(
    reader: R,
    mut collector: ContentCollector<'_>,
) -> Result<LocalStreamOutcome, LocalRuntimeError> {
    let mut limited = BufReader::new(reader.take((LOCAL_ASSISTANT_MAX_RESPONSE_BYTES + 1) as u64));
    let mut bytes = Vec::new();
    limited
        .read_to_end(&mut bytes)
        .map_err(|error| map_transport_error(&error))?;
    collector.account_raw(bytes.len())?;
    if bytes.len() > LOCAL_ASSISTANT_MAX_RESPONSE_BYTES {
        return Err(bytes_limit_error());
    }
    let Ok(value) = serde_json::from_slice::<Value>(&bytes) else {
        return failure(
            "invalid_response",
            "The local endpoint returned a response this app cannot read.",
        );
    };
    collector.saw_reasoning = extract_reasoning(&value);
    collector.finish_reason = extract_finish_reason(&value);
    let Some(content) = extract_content(&value) else {
        return Err(empty_content_error(&collector));
    };
    if content.trim().is_empty() {
        return Err(empty_content_error(&collector));
    }
    if !collector.push(&content)? {
        return Ok(LocalStreamOutcome::Cancelled);
    }
    Ok(LocalStreamOutcome::Completed(collector.content))
}

fn map_transport_error(error: &std::io::Error) -> LocalRuntimeError {
    if matches!(
        error.kind(),
        std::io::ErrorKind::TimedOut | std::io::ErrorKind::WouldBlock
    ) {
        return LocalRuntimeError::new(
            "timeout",
            "The local endpoint did not respond within the configured timeout.",
        );
    }
    LocalRuntimeError::new(
        "endpoint_error",
        "Could not reach the local endpoint. Check that it is running and the endpoint is correct.",
    )
}

fn map_ureq_transport(
    error: ureq::Transport,
    started: Instant,
    timeout: Duration,
) -> LocalRuntimeError {
    let rendered = error.to_string().to_ascii_lowercase();
    if started.elapsed() >= timeout
        || rendered.contains("timed out")
        || rendered.contains("timeout")
    {
        return LocalRuntimeError::new(
            "timeout",
            "The local endpoint did not respond within the configured timeout.",
        );
    }
    LocalRuntimeError::new(
        "endpoint_error",
        "Could not reach the local endpoint. Check that it is running and the endpoint is correct.",
    )
}

pub fn stream_local_draft(
    request: &LocalChatRequest,
    cancel: &AtomicBool,
    on_delta: &mut dyn FnMut(&str),
) -> Result<LocalStreamOutcome, LocalRuntimeError> {
    if validate_loopback_endpoint(&request.endpoint).is_err() {
        return failure(
            "non_loopback_endpoint",
            "The local endpoint must use plain http:// on this computer.",
        );
    }
    if is_cancelled(cancel) {
        return Ok(LocalStreamOutcome::Cancelled);
    }
    let timeout = Duration::from_secs(request.timeout_seconds.max(1) as u64);
    let payload = json!({
        "model": request.model,
        "stream": true,
        "max_tokens": request.max_output_tokens,
        // Reasoning models can spend the whole output budget on hidden thinking before
        // returning any draft text. Ask compatible loopback servers to answer directly.
        "reasoning_effort": "none",
        "messages": [
            { "role": "system", "content": request.system },
            { "role": "user", "content": request.user },
        ],
    });
    let body = match serde_json::to_string(&payload) {
        Ok(body) => body,
        Err(_) => {
            return failure(
                "invalid_request",
                "The local draft request could not be prepared.",
            );
        }
    };
    let agent = ureq::AgentBuilder::new()
        .redirects(0)
        .timeout(timeout)
        .build();
    let started = Instant::now();
    let response = match agent
        .post(&request.endpoint)
        .set("Content-Type", "application/json")
        .set("Accept", "text/event-stream, application/json")
        .send_string(&body)
    {
        Ok(response) => response,
        Err(ureq::Error::Status(code, response)) => {
            let status = if code == 0 { response.status() } else { code };
            if (300..400).contains(&status) {
                return failure(
                    "redirect_rejected",
                    "The local endpoint tried to redirect the request. Redirects are not allowed.",
                );
            }
            return failure(
                "endpoint_error",
                format!("The local endpoint returned HTTP {status}."),
            );
        }
        Err(ureq::Error::Transport(transport)) => {
            return Err(map_ureq_transport(transport, started, timeout));
        }
    };
    let status = response.status();
    if (300..400).contains(&status) {
        return failure(
            "redirect_rejected",
            "The local endpoint tried to redirect the request. Redirects are not allowed.",
        );
    }
    if !(200..300).contains(&status) {
        return failure(
            "endpoint_error",
            format!("The local endpoint returned HTTP {status}."),
        );
    }
    let content_type = response
        .header("content-type")
        .unwrap_or("")
        .to_ascii_lowercase();
    let reader = response.into_reader();
    let collector = ContentCollector {
        cancel,
        on_delta,
        content: String::new(),
        characters: 0,
        raw_bytes: 0,
        saw_reasoning: false,
        finish_reason: None,
    };
    let result =
        if content_type.contains("application/json") && !content_type.contains("event-stream") {
            parse_json_response(reader, collector)
        } else {
            parse_sse(reader, collector)
        };
    match result {
        Ok(outcome) => Ok(outcome),
        Err(error) if error.code == "timeout" => Err(error),
        Err(error) => {
            if started.elapsed() >= timeout {
                Err(LocalRuntimeError::new(
                    "timeout",
                    "The local endpoint did not respond within the configured timeout.",
                ))
            } else {
                Err(error)
            }
        }
    }
}

#[cfg(test)]
#[path = "local_runtime_tests.rs"]
mod tests;
