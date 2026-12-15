# World State Engine Specification

## 1. Purpose

Represent the fictional world as a dynamic system rather than a static setting. Places, environments, populations, cultures, institutions, factions, economies, and political structures have histories and change in response to events.

## 2. World domains

- geography: continents, regions, terrain, bodies of water, routes
- settlements: cities, villages, fortresses, districts, buildings
- environment: climate, seasons, weather, ecology, natural resources
- society: populations, classes, communities, customs, cultural practices
- organizations: sects, governments, guilds, armies, institutions
- politics: authority, alliances, rivalries, territory, succession, legitimacy
- economy: trade, scarcity, resources, wealth, infrastructure
- history: wars, migrations, disasters, dynasties, cultural change
- infrastructure: roads, defenses, transport, communications
- world rules: magic, cultivation, technology, law, supernatural systems
- public sentiment: fear, loyalty, resentment, rumor, hope, legitimacy

## 2.1 Static world record foundation

Phase 2.5 adds one static profile per location or organization entity. A profile records a
same-kind parent, an optional organization seat location, summary, details, founded and dissolved
labels, review state, and evidence. It gives the world a durable structure without simulating
change. Dynamic state, consequences, politics, economy, and social response remain later work.

## 3. Dynamic world state

**Phase 4.3 implementation:** `world_transitions` records author-entered prior and new states for
active location and organization entities at active story events, with required active frame,
optional active timeline, immediate or delayed timing, consequence category, directness, explicit
or rule-based or hypothesis basis, certainty, optional validity labels, review reset and terminal
supersede, archive, shared evidence with fail-closed staleness, and deterministic history order.
The Entities drawer shows **World state history** and each Event record shows **World
consequences**. Static world profiles stay unchanged; nothing simulates, cascades, or calls a
model. See [ADR 0027](../adr/0027-world-state-transitions-and-consequences.md) and the
[world-state transition component](../components/world-state-transition.md). Rules, exceptions,
factions, and social response remain Phase 4.4.

Events may change one or more world entities. Model:

- pre-event state
- event and source
- immediate changes
- delayed consequences
- affected entities and populations
- state valid-time
- uncertainty and competing accounts

Do not infer every consequence as fact. Separate explicit consequences, deterministic consequences under author-defined rules, and plausible hypotheses.

## 4. Social response

Responses depend on background, incentives, culture, class, allegiance, information access, and prior history. Avoid treating a population as homogeneous. Support factions within organizations and disagreement among inhabitants.

## 5. Location identity and atmosphere

A location has more than physical coordinates:

- historical identity
- cultural significance
- reputation
- architectural character
- sensory atmosphere
- political meaning
- symbolic/thematic role
- changes over time

## 6. World rules and consistency

Allow authors to define explicit rules and constraints. A rule may have scope, exceptions, historical changes, and competing interpretations. The system can flag possible violations but must not assume all apparent exceptions are errors.

## 7. Consequence exploration

Given an event, the author can request possible consequences across political, social, economic, environmental, cultural, and personal domains. Clearly distinguish established canon from suggested possibilities.

## 8. Acceptance criteria

- Locations and organizations can change over story time.
- Historical state can be queried.
- Events link to affected world entities.
- Multiple perspectives and internal factions are representable.
- World rules can be scoped and have exceptions.
- Maps and diagrams use structured canonical data where accuracy matters.
