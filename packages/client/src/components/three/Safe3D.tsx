import { Component, type ReactNode } from "react";

/**
 * Guards the 2D game against any 3D failure (model load error, WebGL context
 * loss, driver bug). If the 3D subtree throws, we render nothing and the plain
 * 2D board keeps working instead of crashing the whole app.
 */
export default class Safe3D extends Component<{ children: ReactNode; fallback?: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(err: unknown) {
    console.warn("3D layer disabled after error:", err);
  }

  render() {
    if (this.state.failed) return this.props.fallback ?? null;
    return this.props.children;
  }
}
