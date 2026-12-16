import type { LocationMapLocation } from "@writer-copilot/contracts";
import {
  locationRegionLabel,
  locationRegionSource,
  profileReviewLabel,
} from "@/features/workspace/location-map-model";

const cellClass = "border-t border-rule/70 px-2.5 py-2 align-top text-meta text-ink";
const headClass =
  "whitespace-nowrap px-2.5 pb-2 text-left font-mono text-micro uppercase tracking-[0.09em] text-ink-faint";

export function LocationMapTable({
  locations,
  selectedId,
  onSelect,
}: {
  locations: LocationMapLocation[];
  selectedId: string | null;
  onSelect: (entityId: string) => void;
}) {
  return (
    <div
      role="region"
      aria-label="Locations table"
      tabIndex={0}
      className="scroll-thin overflow-x-auto border border-rule focus-visible:outline-2 focus-visible:outline-vermilion"
    >
      <table className="w-full min-w-[52rem] border-collapse text-left">
        <caption className="sr-only">
          Active locations with region, parent, profile review, and linked records
        </caption>
        <thead>
          <tr>
            <th scope="col" className={headClass}>
              Location
            </th>
            <th scope="col" className={headClass}>
              Region
            </th>
            <th scope="col" className={headClass}>
              Source
            </th>
            <th scope="col" className={headClass}>
              Parent
            </th>
            <th scope="col" className={headClass}>
              Profile
            </th>
            <th scope="col" className={headClass}>
              Linked records
            </th>
          </tr>
        </thead>
        <tbody>
          {locations.length === 0 ? (
            <tr>
              <td colSpan={6} className={`${cellClass} text-ink-soft`}>
                No locations match these filters.
              </td>
            </tr>
          ) : (
            locations.map((location) => (
              <tr key={location.entity.id}>
                <td className={cellClass}>
                  <button
                    type="button"
                    aria-pressed={selectedId === location.entity.id}
                    onClick={() => onSelect(location.entity.id)}
                    className="text-left font-medium text-ink underline decoration-rule-strong underline-offset-2 hover:decoration-vermilion focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion"
                  >
                    {location.entity.name}
                  </button>
                </td>
                <td className={cellClass}>{locationRegionLabel(location)}</td>
                <td className={cellClass}>{locationRegionSource(location)}</td>
                <td className={cellClass}>
                  {location.parent ? location.parent.name : "No parent"}
                </td>
                <td className={cellClass}>{profileReviewLabel(location)}</td>
                <td className={cellClass}>
                  {[
                    location.organizations.length ? `${location.organizations.length} org` : null,
                    location.scenes.length ? `${location.scenes.length} scene` : null,
                    location.events.length ? `${location.events.length} event` : null,
                    location.transitions.length
                      ? `${location.transitions.length} transition`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "None"}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
