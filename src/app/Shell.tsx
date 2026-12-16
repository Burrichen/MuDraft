import { useEffect, useRef } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { Icon } from "../components/Icon";
import { ArtworkConsent } from "../features/artwork/ArtworkConsent";
import { Tooltip } from "../components/Tooltip";
import { isPersistableRoute } from "../services/preferences";
import { HealthStatus } from "./HealthStatus";
import { useHealth } from "./useHealth";
import { UpdateProvider } from "./UpdateProvider";
import { BOTTOM_NAV_ITEMS, isUnderMore, MORE_PATH, NAV_ITEMS } from "./navigation";
import { usePreferences } from "./preferencesContext";
import { useMediaQuery } from "./useMediaQuery";
import "./shell.css";

/** Below this width (including high zoom) the sidebar is always the compact rail. */
export const NARROW_QUERY = "(max-width: 45rem)";

/** Portrait phones swap the sidebar for a bottom bar. Landscape and tablets keep the rail. */
export const MOBILE_QUERY = "(max-width: 45rem) and (orientation: portrait)";

export function Shell() {
  const { prefs, update, problem, dismissProblem } = usePreferences();
  const { pathname } = useLocation();
  const narrow = useMediaQuery(NARROW_QUERY);
  const mobile = useMediaQuery(MOBILE_QUERY);
  const health = useHealth();
  const compact = narrow || prefs.sidebarCollapsed;
  const mainRef = useRef<HTMLElement>(null);
  const firstRender = useRef(true);

  // Remember where the user is so a restart reopens the same page. Each path is requested
  // once per visit, so a failed save (which reverts lastRoute) cannot retry in a loop.
  const requestedRoute = useRef<string | null>(null);
  useEffect(() => {
    if (
      isPersistableRoute(pathname) &&
      pathname !== prefs.lastRoute &&
      pathname !== requestedRoute.current
    ) {
      requestedRoute.current = pathname;
      update({ lastRoute: pathname });
    }
  }, [pathname, prefs.lastRoute, update]);

  // After in-app navigation, move focus to the new page's heading for keyboard and
  // screen-reader users. The initial load keeps the browser's default focus.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const heading = mainRef.current?.querySelector<HTMLElement>("h1");
    heading?.focus({ preventScroll: false });
  }, [pathname]);

  return (
    <UpdateProvider>
      <div className="shell" data-compact={compact} data-mobile={mobile}>
        {/* Moves focus directly: with hash routing, following "#main-content" would navigate. */}
        <a
          className="skip-link"
          href="#main-content"
          onClick={(e) => {
            e.preventDefault();
            mainRef.current?.querySelector<HTMLElement>("h1")?.focus();
          }}
        >
          Skip to content
        </a>
        {!mobile && (
          <aside className="sidebar" aria-label="Sidebar">
            <div className="sidebar-header">
              <span className="brand" aria-hidden={compact}>
                <span className="brand-mark">
                  <Icon name="music" size={18} />
                </span>
                <span className="brand-name">MuDraft</span>
              </span>
              {!narrow && (
                <Tooltip
                  content={compact ? "Expand sidebar" : "Collapse sidebar"}
                  placement="right"
                >
                  <button
                    type="button"
                    className="icon-button sidebar-toggle"
                    aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
                    aria-expanded={!compact}
                    aria-controls="primary-nav"
                    onClick={() => {
                      update({ sidebarCollapsed: !prefs.sidebarCollapsed });
                    }}
                  >
                    <Icon name={compact ? "expand" : "collapse"} size={18} />
                  </button>
                </Tooltip>
              )}
            </div>
            <nav id="primary-nav" aria-label="Main">
              <ul className="nav-list">
                {NAV_ITEMS.map((item) => (
                  <li key={item.path}>
                    <Tooltip content={item.label} placement="right" enabled={compact}>
                      <NavLink to={item.path} className="nav-link">
                        <Icon name={item.icon} />
                        <span className={compact ? "visually-hidden" : "nav-label"}>
                          {item.label}
                        </span>
                      </NavLink>
                    </Tooltip>
                  </li>
                ))}
              </ul>
            </nav>
            <HealthStatus state={health} compact={compact} />
          </aside>
        )}
        <main id="main-content" ref={mainRef} className="content" tabIndex={-1}>
          {problem && (
            <div className="banner" role="alert">
              <Icon name="alert" size={18} />
              <p className="banner-text">{problem}</p>
              <button
                type="button"
                className="icon-button"
                aria-label="Dismiss message"
                onClick={dismissProblem}
              >
                <Icon name="close" size={16} />
              </button>
            </div>
          )}
          <div className="content-inner">
            <Outlet context={health} />
          </div>
          <ArtworkConsent />
        </main>
        {mobile && (
          <nav className="bottom-nav" aria-label="Main">
            <ul>
              {BOTTOM_NAV_ITEMS.map((item) => {
                const isMore = item.path === MORE_PATH;
                return (
                  <li key={item.path}>
                    <NavLink
                      to={item.path}
                      className={({ isActive }) =>
                        `bottom-nav-link${isActive || (isMore && isUnderMore(pathname)) ? " active" : ""}`
                      }
                      data-alert={isMore && health.kind === "error" ? "true" : undefined}
                    >
                      <Icon name={item.icon} size={22} />
                      <span>{item.label}</span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </div>
    </UpdateProvider>
  );
}
