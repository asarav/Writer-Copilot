# Intelligence, Models, Retrieval, and Agent Framework

## 1. Hybrid intelligence strategy

Do not use a generative LLM for every task. Use the least expensive and most reliable method that can perform the task.

### Layer 1: Deterministic logic

Examples: counts, timeline constraints, graph traversal, explicit world-rule checks, word statistics, revision diffs, dependency analysis, chronology sorting when constraints permit.

### Layer 2: Conventional NLP and specialized ML

Examples: entity recognition, coreference candidates, dialogue attribution, sentence parsing, embeddings, semantic similarity, scene classification, topic shifts, reranking.

### Layer 3: Generative reasoning

Examples: interpret character motivation, assess thematic development, explore originality, provide literary critique, synthesize research, generate alternatives.

### Layer 4: External capabilities

Optional web research, hosted inference, and image generation. External processing requires explicit authorization and clear disclosure.

## 2. Narrative-aware context assembly

The model should not be asked to rediscover the entire novel from raw prose for every request.

Context assembly should retrieve relevant:

- User question and task.
- Author intent and project style profile.
- Character dossiers and time-specific state.
- Relevant relationships.
- Events and causal dependencies.
- Scene and plotline context.
- World-state snapshots.
- Knowledge-state information.
- Relevant source passages.
- Relevant prior editorial decisions.
- Constraints about spoiler/reveal position.
- Model capability and context limits.

Context must be scoped to the requested narrative point. A reader-facing analysis of chapter 4 must not leak facts revealed in chapter 20 unless explicitly requested.

## 3. Retrieval strategy

Use hybrid retrieval:

- FTS5 lexical retrieval.
- Entity and alias lookup.
- Metadata filters (chapter, timeline, frame, character, location, revision).
- Semantic retrieval.
- Graph traversal.
- Temporal constraints.
- Reranking where useful.

Return evidence references, not only text chunks. Avoid treating embedding similarity as truth or causal relevance.

## 4. Agent framework

Agents are task configurations over shared tools and context services, not autonomous chatbots with independent knowledge stores.

Core framework:

- Tool registry with typed input/output schemas.
- Permission and confirmation layer.
- Context builder.
- Provider/model selection.
- Structured response contracts.
- Evidence and citation enforcement.
- Cancellation and job state.
- Audit record of tool use and external data transfer.

Possible roles:

- Continuity investigator.
- Character analyst.
- Developmental editor.
- Prose stylist.
- Copy editor.
- AI beta reader.
- Genre reader.
- Skeptical reader.
- Plot analyst.
- Creative ideation partner.
- Researcher.
- Publication assistant.

Distinct roles must have distinct evaluation rubrics and context policies, not only different system prompts.

## 5. Tool permissions

Classify tools:

- Read-only project query.
- Local analysis.
- Draft suggestion.
- Create derived artifact.
- Modify structured author data.
- Modify manuscript.
- External network request.
- External content transfer.
- Image generation or retrieval.
- Export.

Read-only and local analysis can generally run without confirmation. Changes to author-owned content require explicit user initiation and review. External transfer must disclose the payload and provider. No agent may silently modify canon or manuscript.

## 6. Model registry

Track:

- provider/runtime
- model ID and version
- task capabilities
- context length
- quantization
- hardware requirements
- supported platforms
- license and redistribution status
- commercial-use restrictions where applicable
- performance notes
- installation/download source
- user trust/availability state

Candidate families and tools are not final selections. Verify current licenses and model cards before adoption.

## 7. Local model strategy

Support CPU-only operation and optional GPU acceleration. Do not assume NVIDIA hardware. Candidate local runtimes include llama.cpp and Ollama adapters. Model downloads are opt-in and not bundled with the installer. Explain storage, memory, speed, and hardware tradeoffs.

## 8. External provider strategy

External text, research, and image providers are optional adapters. Before sending content:

- Identify provider.
- Identify exact content scope.
- Explain purpose.
- Let user approve.
- Respect project-level provider restrictions.
- Record provider and operation in an audit history.
- Avoid sending the whole manuscript when selected passages and structured context suffice.

## 9. Structured output

Prefer typed JSON schemas for extraction and tool results. Validate output before persistence. Invalid or partial model output must not corrupt project data. Keep raw model response only when useful and permitted; label it as untrusted output.

## 10. Failure behavior

If a model is unavailable, malformed, slow, or produces unsupported claims:

- Preserve ordinary writing functionality.
- Show failure state.
- Do not invent completed analysis.
- Allow retry/cancel.
- Retain source evidence and partial results with explicit status.
- Never silently downgrade a user-approved privacy setting.
