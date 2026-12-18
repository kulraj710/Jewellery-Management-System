// Turns a Firestore failure into something the person at the counter can act on.

export type FriendlyError = {
  code: string;
  title: string;
  detail: string;
};

export function describeFirebaseError(error: unknown): FriendlyError {
  const code = String((error as any)?.code ?? "unknown").replace(/^firestore\//, "");
  const rawMessage = String((error as any)?.message ?? error ?? "");

  switch (code) {
    case "permission-denied":
      return {
        code,
        title: "The database refused access",
        detail:
          "Firestore's security rules are blocking this app, so invoices can't be loaded or saved. The rules for the Firebase project need to be updated in the Firebase console (Firestore Database > Rules).",
      };
    case "unauthenticated":
      return {
        code,
        title: "Sign-in required",
        detail: "The database only accepts requests from signed-in users.",
      };
    case "unavailable":
    case "deadline-exceeded":
      return {
        code,
        title: "Can't reach the database",
        detail: "Check the internet connection and try again.",
      };
    case "resource-exhausted":
      return {
        code,
        title: "Database quota reached",
        detail:
          "The Firebase project has hit its usage limit for now. Try again later or check the plan in the Firebase console.",
      };
    case "not-found":
      return {
        code,
        title: "Invoice not found",
        detail: "It may have been deleted.",
      };
    default:
      return {
        code,
        title: "Something went wrong",
        detail: rawMessage || "Unknown error.",
      };
  }
}
