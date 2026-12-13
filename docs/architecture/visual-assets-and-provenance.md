# Visual Assets, Visual Canon, and Provenance

## 1. Purpose

Provide a common visual asset foundation for creative exploration, narrative understanding, and publication production. The Visualization Studio consumes narrative entities and world data; it must not create a separate source of fictional truth.

## 2. Asset origins

- User imported.
- Locally generated.
- Externally generated.
- Retrieved from the web or an image collection.
- Application rendered (graphs, maps, diagrams).
- Commissioned or externally supplied.

## 3. Asset lifecycle

Suggested statuses:

- Reference: inspiration, not necessarily accurate.
- Exploratory: experimental.
- Candidate: potential canonical design.
- Approved: author-approved visual reference.
- Production-ready: approved for publication use.
- Published: used in a released edition.
- Superseded: replaced by a later approved asset.

A generated image must never become canon automatically.

## 4. Metadata

Each asset should record:

- stable asset ID and project ID
- title and description
- type (character, location, environment, scene, event, object, map, diagram, mood board, cover, interior illustration, other)
- origin
- status
- file path and content hash
- source URL where applicable
- creator and attribution
- license and restrictions
- retrieval date
- prompt and negative prompt where supported
- provider/model/version
- generation settings
- reference images used
- linked narrative entities and relationship type
- manuscript revision or source references
- creation and modification timestamps
- publication-use permission/status

## 5. Visual Canon

Character visual profiles:

- canonical appearance description
- physical features
- clothing and equipment
- distinctive details
- palette and art direction
- approved references
- chronological variations
- changes caused by events (scars, age, clothing, injury, equipment)
- author-approved alternatives

Location profiles:

- geography and layout
- architecture and materials
- climate, vegetation, lighting, atmosphere
- palette and landmarks
- sublocations
- historical/seasonal variations

Object profiles:

- shape, materials, scale, markings
- function and ownership
- state changes
- historical versions

Identity consistency across image models cannot be guaranteed. Use reference-conditioned generation where supported and clearly communicate limitations.

## 6. Asset relationships

An asset can depict, reference, be inspired by, be an alternative design for, or represent a historical version of one or more entities. Assets may link to scenes, events, passages, locations, characters, and publication placements.

## 7. Retrieval

Potential sources include Wikimedia Commons, Openverse, and other providers after API, licensing, and availability review. Record creator, source, license, attribution, and restrictions. A retrieved image is not automatically cleared for commercial publication.

## 8. Generation

Define provider-independent interfaces for:

- capability discovery
- availability checks
- prompt submission
- reference-image support
- generation progress
- cancellation
- output retrieval
- metadata capture

Support local generation as an optional capability and hosted generation as an explicitly authorized option. Do not bundle large model weights.

## 9. Native visualizations

Canonical maps and diagrams must be rendered from structured data:

- geographic maps
- faction territories
- routes
- family trees
- relationship graphs
- organizational hierarchies
- timelines
- event dependency graphs
- character knowledge progression
- plotline structures

AI-generated maps may be artistic interpretations. They must not be treated as geographically or canonically authoritative unless reviewed and represented as structured data.

## 10. Mood boards and workspaces

Support collections, freeform canvas, notes, annotations, comparisons, asset history, source-passage navigation, entity links, and publication placement. The workspace must remain useful with imported assets and native diagrams even without image generation.
