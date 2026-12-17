"use client";

import React from "react";
import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import { ErrorFallback } from "./ErrorFallback";
import { reportBoundaryError } from "@/lib/errors/errorBoundaryUtils";

export interface ErrorFallbackRenderProps {
  error: Error;
  errorId: string;
  reset: () => void;
}

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  boundaryName?: string;
  variant?: "full" | "shell" | "section";
  title?: string;
  description?: string;
  homeHref?: string | null;
  homeLabel?: string;
  /**
   * When any value in resetKeys changes while the boundary is in an error state,
   * the boundary automatically resets (e.g. pathname or currentBranchId).
   */
  resetKeys?: readonly unknown[];
  fallback?: React.ReactNode;
  fallbackRender?: (props: ErrorFallbackRenderProps) => React.ReactNode;
  onError?: (error: Error, info: React.ErrorInfo, errorId: string) => void;
  onReset?: () => void;
}

interface InnerErrorBoundaryProps extends ErrorBoundaryProps {
  onQueryReset?: () => void;
}

interface InnerErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorId: string | null;
}

function areResetKeysEqual(
  a?: readonly unknown[],
  b?: readonly unknown[],
): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  return a.every((item, index) => Object.is(item, b[index]));
}

/**
 * Class-based React Error Boundary (React requires class components for
 * getDerivedStateFromError / componentDidCatch).
 */
class ErrorBoundaryClass extends React.Component<
  InnerErrorBoundaryProps,
  InnerErrorBoundaryState
> {
  state: InnerErrorBoundaryState = {
    hasError: false,
    error: null,
    errorId: null,
  };

  static getDerivedStateFromError(error: Error): Partial<InnerErrorBoundaryState> {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    const errorId = reportBoundaryError(error, {
      boundaryName: this.props.boundaryName ?? "ComponentBoundary",
      source: "react-boundary",
    });
    this.setState({ errorId });
    this.props.onError?.(error, info, errorId);
  }

  componentDidUpdate(prevProps: InnerErrorBoundaryProps): void {
    if (
      this.state.hasError &&
      !areResetKeysEqual(prevProps.resetKeys, this.props.resetKeys)
    ) {
      this.resetBoundary();
    }
  }

  resetBoundary = (): void => {
    this.props.onQueryReset?.();
    this.props.onReset?.();
    this.setState({
      hasError: false,
      error: null,
      errorId: null,
    });
  };

  render(): React.ReactNode {
    if (this.state.hasError && this.state.error) {
      const errorId = this.state.errorId ?? "ERR-RENDER";

      if (this.props.fallback !== undefined) {
        return this.props.fallback;
      }

      if (this.props.fallbackRender) {
        return this.props.fallbackRender({
          error: this.state.error,
          errorId,
          reset: this.resetBoundary,
        });
      }

      return (
        <ErrorFallback
          error={this.state.error}
          errorId={errorId}
          reset={this.resetBoundary}
          boundaryName={this.props.boundaryName}
          variant={this.props.variant ?? "section"}
          title={this.props.title}
          description={this.props.description}
          homeHref={this.props.homeHref}
          homeLabel={this.props.homeLabel}
        />
      );
    }

    return this.props.children;
  }
}

/**
 * Production React Error Boundary integrated with TanStack Query's
 * QueryErrorResetBoundary so "Try Again" resets both component state and errored queries.
 */
export function ErrorBoundary(props: ErrorBoundaryProps) {
  const { reset } = useQueryErrorResetBoundary();
  return <ErrorBoundaryClass {...props} onQueryReset={reset} />;
}

export default ErrorBoundary;
