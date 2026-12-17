use std::fmt;
use std::str::FromStr;

use serde::{Deserialize, Serialize};
use uuid::Uuid;

macro_rules! id_type {
    ($name:ident, $label:literal) => {
        #[derive(
            Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize,
        )]
        #[serde(transparent)]
        pub struct $name(Uuid);

        impl $name {
            pub fn new() -> Self {
                Self(Uuid::now_v7())
            }

            pub fn as_uuid(&self) -> Uuid {
                self.0
            }
        }

        impl Default for $name {
            fn default() -> Self {
                Self::new()
            }
        }

        impl fmt::Display for $name {
            fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
                write!(f, "{}", self.0)
            }
        }

        impl FromStr for $name {
            type Err = uuid::Error;

            fn from_str(s: &str) -> Result<Self, Self::Err> {
                Ok(Self(Uuid::parse_str(s)?))
            }
        }

        impl From<Uuid> for $name {
            fn from(value: Uuid) -> Self {
                Self(value)
            }
        }

        impl AsRef<Uuid> for $name {
            fn as_ref(&self) -> &Uuid {
                &self.0
            }
        }

        impl $name {
            pub const LABEL: &'static str = $label;
        }
    };
}

id_type!(ProjectId, "project");
id_type!(BookId, "book");
id_type!(DocumentId, "document");
id_type!(RevisionId, "revision");
id_type!(SnapshotId, "snapshot");
id_type!(EventId, "event");
id_type!(ImportId, "import");
id_type!(EntityId, "entity");
id_type!(AliasId, "alias");
id_type!(FactId, "fact");
id_type!(EvidenceId, "evidence");
id_type!(RelationshipId, "relationship");
id_type!(NarrativeFrameId, "narrative frame");
id_type!(NarrativeTimelineId, "narrative timeline");
id_type!(SceneId, "scene");
id_type!(EventRecordId, "event record");
id_type!(WorldProfileId, "world profile");
id_type!(MentionId, "entity mention");
id_type!(SceneProposalId, "scene proposal");
id_type!(EventProposalId, "event proposal");
id_type!(DialogueAttributionId, "dialogue attribution");
id_type!(ContinuityFindingId, "continuity finding");
id_type!(CharacterProfileId, "character profile");
id_type!(CharacterStateId, "character state");
id_type!(CharacterKnowledgeId, "character knowledge");
id_type!(ReaderRevealId, "reader reveal");
id_type!(WorldTransitionId, "world state transition");
id_type!(WorldRuleId, "world rule");
id_type!(SocialResponseId, "social response");
id_type!(MeaningRecordId, "meaning record");
id_type!(VisualAssetId, "visual asset");
id_type!(VisualBoardId, "visual board");
id_type!(VisualBoardItemId, "visual board item");
id_type!(ResearchSourceId, "research source");
id_type!(ResearchNoteId, "research note");

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_round_trip_as_strings() {
        let id = ProjectId::new();
        let text = id.to_string();
        let parsed: ProjectId = text.parse().expect("parse project id");
        assert_eq!(id, parsed);
    }
}
