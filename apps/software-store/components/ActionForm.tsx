"use client";
import { useActionState, startTransition, useEffect, useRef } from "react";
import type { State } from "@/app/actions";
export default function ActionForm({
  action,
  children,
  label = "บันทึก",
  className = "stack",
  secondarySubmitLabel,
  resetOnSuccess = true,
}: {
  action: (state: State, data: FormData) => Promise<State>;
  children?: React.ReactNode;
  label?: string;
  className?: string;
  secondarySubmitLabel?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, dispatch, pending] = useActionState(action, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.success && resetOnSuccess) formRef.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <form
      ref={formRef}
      action={dispatch}
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(
          event.currentTarget,
          (event.nativeEvent as SubmitEvent).submitter,
        );
        // Dispatch manually so a validation error does not reset the user's fields.
        startTransition(() => dispatch(data));
      }}
    >
      <fieldset disabled={pending} style={{ display: "contents" }}>
        {children}
      </fieldset>
      <button className="btn" disabled={pending}>
        {pending ? "กำลังดำเนินการ…" : label}
      </button>
      {secondarySubmitLabel && (
        <button
          className="btn ghost"
          name="intent"
          value="notify"
          disabled={pending}
        >
          {secondarySubmitLabel}
        </button>
      )}
      {state.error && (
        <p className="error" role="alert">
          {state.error}
        </p>
      )}
      {state.success && (
        <p className="notice" role="status">
          {state.success}
        </p>
      )}
    </form>
  );
}
