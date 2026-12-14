/**
 * The result of a form action, in live regions that are always in the page: a region that
 * appears together with its text is not announced reliably, one whose text changes is.
 */
export function FormMessages({ error, done }: { error?: string; done?: string }) {
  return (
    <>
      <div role="alert" className={error ? "message message-error" : "live-idle"}>
        {error}
      </div>
      <div role="status" className={done ? "message message-ok" : "live-idle"}>
        {done}
      </div>
    </>
  );
}
