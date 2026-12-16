import { Link, useOutletContext } from "react-router";
import { Icon } from "../components/Icon";
import { PageHeader } from "../components/PageHeader";
import { QuickSync } from "../features/sync/QuickSync";
import { HealthStatus } from "./HealthStatus";
import type { HealthState } from "./useHealth";
import { MORE_ITEMS } from "./navigation";

/** The bottom bar's fifth tab: sections that don't fit on it, plus the storage status. */
export function MorePage() {
  const health = useOutletContext<HealthState>();
  return (
    <section className="more-page">
      <PageHeader title="More" />
      <QuickSync />
      <ul className="more-list">
        {MORE_ITEMS.map((item) => (
          <li key={item.path}>
            <Link to={item.path} state={{ from: "/more" }} className="more-row">
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </Link>
          </li>
        ))}
      </ul>
      <HealthStatus state={health} />
    </section>
  );
}
