export type Option = { value: string; label: string };
export type SelectProps = {
  label: string; options: Option[]; placeholder?: string;
  value: string[]; onChange: (value: string[]) => void;
  /** Without `multi`, `value` holds at most one item. */
  multi?: boolean;
};
