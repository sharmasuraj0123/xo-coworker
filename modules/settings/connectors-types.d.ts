type ConnectorScope = ReturnType<typeof import("../../core/kernel/scope.js").createScope>;

export interface RowAction {
  id: string;
  label: string;
  pri?: boolean;
  danger?: boolean;
  busy?: boolean;
  off?: boolean;
  name?: string;
}

export interface ConnectorRow {
  who: string;
  icon: string;
  name: string;
  tone?: string;
  /** Markup: the caller escapes what came from the server. */
  line: string;
  checking?: boolean;
  actions: RowAction[];
  more?: string;
  err?: string;
}

export interface PasteForm {
  form: string;
  label: string;
  submit: string;
  secret?: boolean;
  pattern?: string;
  placeholder?: string;
  /** Markup. */
  lead?: string;
  /** Markup. */
  hint?: string;
  /** Markup: a link to the page the value comes from. */
  link?: string;
  busy?: boolean;
}

export interface ConnectorOptions {
  scope: ConnectorScope;
  announce(text: string): void;
  draw(): void;
  focus(selector: string): void;
}

export interface VercelState {
  st: import("../../core/platform/connector-response-types.d.ts").VercelStatus | null;
  /** The token form, or the address form of a sign-in started in the browser. */
  form: "" | "token" | "browser";
  url: string;
  until: number;
  busy: string;
  err: string;
  confirm: boolean;
}

export interface DriveSession {
  id: string;
  /** The sign-in page, once the server has it. */
  url: string;
  /** The address was handed in: the server is finishing. */
  sent: boolean;
  until: number;
}

export interface DriveState {
  remotes: import("../../core/platform/connector-response-types.d.ts").DriveRemote[] | null;
  down: string;
  err: string;
  manage: boolean;
  naming: boolean;
  session: DriveSession | null;
  busy: "" | "add" | "finish" | "remove";
  confirm: string;
}

export interface DriveMeta {
  name: string;
  provider: string;
  icon: string;
}

export interface ConnectorControls {
  scope: ConnectorScope;
  box(): Element | null;
  find(who: string): Connector | undefined;
}

/** One connector's row (or group): it draws itself, reads its state, and takes its buttons and forms. */
export interface Connector {
  html(): string;
  read(): Promise<void>;
  act(action: string, control: Element): void;
  submit(action: string, value: string): void;
}
