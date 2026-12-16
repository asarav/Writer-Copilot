use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

/// Tracks cancellation flags for in-flight local drafts by run id.
pub struct LocalRunManager {
    runs: Mutex<HashMap<String, Arc<AtomicBool>>>,
}

impl LocalRunManager {
    pub fn new() -> Self {
        Self {
            runs: Mutex::new(HashMap::new()),
        }
    }

    pub fn register(&self, run_id: String, cancel: Arc<AtomicBool>) {
        if let Ok(mut runs) = self.runs.lock() {
            runs.insert(run_id, cancel);
        }
    }

    pub fn cancel(&self, run_id: &str) -> bool {
        let Ok(runs) = self.runs.lock() else {
            return false;
        };
        let Some(flag) = runs.get(run_id) else {
            return false;
        };
        flag.store(true, Ordering::SeqCst);
        true
    }

    pub fn remove(&self, run_id: &str) {
        if let Ok(mut runs) = self.runs.lock() {
            runs.remove(run_id);
        }
    }
}

impl Default for LocalRunManager {
    fn default() -> Self {
        Self::new()
    }
}
