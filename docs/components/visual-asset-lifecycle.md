# Component Specification: Visual Asset Lifecycle

## Responsibility

Manage imported, retrieved, generated, and application-rendered visual assets across creative and publication workflows.

## Asset types

Character, location, environment, scene, event, object, map, diagram, mood board, storyboard, cover, interior illustration, promotional artwork, and other.

## Required metadata

Asset ID, project ID, title, type, origin, status, file path, content hash, created/updated timestamps, linked entities, source references, prompt/model/provider where applicable, source URL, creator, attribution, license, restrictions, and publication-use status.

## Lifecycle

Reference -> Exploratory -> Candidate -> Approved -> Production-ready -> Published. Superseded is available from any previously approved state. Status changes require user action.

## Storage

Store binaries in project asset directories; store metadata and relationships in SQLite. Do not put large image binaries in relational tables. Ensure relocation and project export preserve references.

## Rights

Creative reference status does not imply publication rights. Retrieved and externally supplied images require rights review before publication. Record license text or stable license identifier and attribution requirements.

## Acceptance criteria

An asset can be traced to its origin, linked to multiple entities, compared with prior versions, and independently approved for publication use.
