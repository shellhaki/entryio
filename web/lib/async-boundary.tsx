"use client";

import { Component, Suspense, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

type BoundaryState = { failed: unknown | null; attempt: number };

export class AsyncBoundary extends Component<{ children: ReactNode; pending: ReactNode }, BoundaryState> {
  state: BoundaryState = { failed: null, attempt: 0 };

  static getDerivedStateFromError(failed: unknown): Partial<BoundaryState> {
    return { failed };
  }

  render() {
    if (this.state.failed) {
      const message = this.state.failed instanceof Error ? this.state.failed.message : "request failed";
      return (
        <div className="rounded-xl border border-destructive/40 bg-card p-5 text-sm" role="alert">
          <p className="text-destructive">{message}</p>
          <Button
            variant="link"
            className="mt-1 h-auto p-0"
            onClick={() => this.setState({ failed: null, attempt: this.state.attempt + 1 })}
          >
            Retry
          </Button>
        </div>
      );
    }
    return (
      <Suspense key={this.state.attempt} fallback={this.props.pending}>
        {this.props.children}
      </Suspense>
    );
  }
}
