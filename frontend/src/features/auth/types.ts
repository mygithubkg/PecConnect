export type ConsentRecord = {
  document_type: "terms" | "privacy";
  version: string;
  accepted_at?: string;
};
