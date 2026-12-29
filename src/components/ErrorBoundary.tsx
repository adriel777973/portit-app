import { Component, type ReactNode } from "react";

interface State { error: Error | null }

/**
 * Without this, an uncaught error anywhere below <App/> (a bad import, a
 * null a page didn't guard against, a Supabase call throwing) renders a
 * blank white page with nothing in the UI — the error only shows in the
 * browser console. This catches it and prints the real message on screen,
 * so "the page is crashing" comes with the one thing needed to fix it.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: { componentStack: string }) {
    console.error("PORTit crashed:", error, info.componentStack);
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, fontFamily: "monospace", background: "#0b0f19", color: "#f3f4f6" }}>
        <div style={{ maxWidth: 640 }}>
          <h1 style={{ fontFamily: "sans-serif", fontSize: 20, marginBottom: 12 }}>PORTit hit an error</h1>
          <p style={{ fontFamily: "sans-serif", opacity: 0.8, marginBottom: 12 }}>
            Copy the text below exactly and send it back — that's what's needed to fix this.
          </p>
          <pre style={{ whiteSpace: "pre-wrap", background: "#131a28", padding: 16, borderRadius: 12, fontSize: 13, overflow: "auto" }}>
            {error.name}: {error.message}
            {"\n\n"}
            {error.stack}
          </pre>
          <button
            onClick={() => location.reload()}
            style={{ marginTop: 16, padding: "10px 16px", borderRadius: 10, background: "#f97316", color: "#fff", border: 0, fontFamily: "sans-serif", cursor: "pointer" }}
          >
            Reload
          </button>
        </div>
      </div>
    );
  }
}
