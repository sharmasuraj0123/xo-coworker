type ConnectorScope = ReturnType<typeof import("../../core/kernel/scope.js").createScope>;

export interface RowAction {
  id: string;
  label: string;
  /** another action's icon, when this one's id isn't what it does (Replace opens the add form) */
  icon?: string;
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
}

/** A Connect under way: the link Composio gave, once it did, and the request to ask about. */
export interface AppConnecting {
  url: string;
  request: string;
  tries: number;
}

export interface AppsState {
  data: import("../../core/platform/composio-response-types.d.ts").ComposioToolkits | null;
  down: string;
  keyForm: boolean;
  confirm: boolean;
  busy: "" | "key" | "remove";
  err: string;
  connecting: Record<string, AppConnecting>;
  turning: string;
  tileErr: Record<string, string>;
}

export interface AppDialogState {
  toolkit: import("../../core/platform/composio-response-types.d.ts").ComposioToolkit;
  accounts: import("../../core/platform/composio-response-types.d.ts").ComposioAccount[] | null;
  tools: import("../../core/platform/composio-response-types.d.ts").ComposioTool[] | null;
  busy: string;
  err: string;
}

export interface AppConnectOptions {
  scope: ConnectorScope;
  announce(text: string): void;
  state: AppsState;
  set(patch: Partial<AppsState>): void;
  read(): Promise<void>;
  focus(selector: string): void;
  toolkit(id: string): import("../../core/platform/composio-response-types.d.ts").ComposioToolkit | undefined;
  tileControl(id: string): string;
}

export type AppWrite<T> = (signal: AbortSignal) => Promise<T>;

export interface AppDialogOptions {
  scope: ConnectorScope;
  announce(text: string): void;
  /** Something changed on the server: the grid reads again. */
  changed(): void;
  /** The dialog closed: focus goes back to the tile that opened it. */
  closed(id: string): void;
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
