// TypeScript types of the OECM 1.0 and 1.1 models that DomainMap reads: one resolved document, as written
// or in the normalized form. They follow the schemas in spec/oecm-1.1, member for member, for the
// modules DomainMap shows; the contracts and views modules are kept as plain entities. Written by
// hand, as the schemas compose entity types in a way that type generators do not follow; the
// schema tests check a model that uses every module against both.

/** Members whose names start with `x-`: extensions, any JSON. */
export type Extensions = { [name: `x-${string}`]: unknown };

/** A local identifier, or a qualified one (`namespace/local-id`) in the normalized form. */
export type Id = string;
/** A reference: `local-id`, `namespace/local-id` or `/local-id`. */
export type Reference = string;
/** CommonMark text. */
export type Markdown = string;
/** A date, or a date and time with its offset (RFC 3339). */
export type DateTime = string;

export interface Link extends Extensions {
  url: string;
  title?: string;
  type?: string;
  formats?: Record<string, unknown>;
}

export interface DocumentLocator extends Extensions {
  document: Reference;
  operationId?: string;
  method?: 'get' | 'put' | 'post' | 'delete' | 'options' | 'head' | 'patch' | 'trace' | 'query';
  path?: string;
  channel?: string;
  message?: string;
  pointer?: string;
  label?: string;
}

export type Basis = 'documented' | 'declared' | 'observed' | 'inferred' | 'asserted';

export interface Citation extends Extensions {
  source?: Reference;
  basis?: Basis;
  /** JSON Pointers from the entity to the members the source gives. */
  about?: string[];
  capturedAt?: DateTime;
  note?: string;
}

export interface Alternative extends Extensions {
  member: string;
  value?: unknown;
  rank?: 'normal' | 'deprecated';
  citations?: Citation[];
  reliability?: number;
  note?: string;
}

export type CoverageLevel = 'covered' | 'partial' | 'uncovered';

export interface Coverage extends Extensions {
  level?: CoverageLevel;
  note?: Markdown;
}

/** Where something is present ([Presence in environments]). */
export interface Presence {
  environments?: Reference[];
  exceptEnvironments?: Reference[];
}

export interface Named {
  name?: string;
  title?: string;
  language?: string;
}

/** The members of every entity. */
export interface Entity extends Named, Presence, Extensions {
  summary?: string;
  description?: Markdown;
  aliases?: string[];
  tags?: string[];
  properties?: Record<string, string | number | boolean>;
  links?: Link[];
  documentation?: DocumentLocator[];
  formats?: Record<string, unknown>;
  citations?: Citation[];
  alternatives?: Alternative[];
  reliability?: number;
  coverage?: Coverage;
  formerIds?: string[];
}

/** The members of entities that people build, run or are responsible for. */
export interface OwnedEntity extends Entity {
  owner?: Reference;
  /** Known values: planned, experimental, active, deprecated, retired. */
  lifecycle?: string;
}

export type Technology =
  | string
  | ({
      name: string;
      /** Known values: language, runtime, framework, library, product, platform. */
      kind?: string;
      version?: string;
    } & Extensions);

export interface Relationship extends Entity {
  type: string;
  source: Reference;
  target: Reference;
}

// Business ------------------------------------------------------------------------------------

export interface Domain extends OwnedEntity {
  kind?: string;
  parent?: Reference;
}

export interface Group extends Entity {
  kind?: string;
  parent?: Reference;
  email?: string;
  picture?: string;
}

export interface Person extends Entity {
  email?: string;
  picture?: string;
  memberOf?: Reference[];
}

// Architecture --------------------------------------------------------------------------------

export interface System extends OwnedEntity {
  kind?: string;
  domain?: Reference;
  parent?: Reference;
  repositories?: Reference[];
  external?: boolean;
}

export interface CodeLocation extends Extensions {
  repository: Reference;
  path?: string;
  revision?: string;
}

export interface Component extends OwnedEntity {
  kind?: string;
  system?: Reference;
  parent?: Reference;
  technologies?: Technology[];
  source?: CodeLocation;
  responsibilities?: string[];
  infrastructureNames?: string[];
  peripheral?: boolean;
  codenames?: string[];
  domain?: Reference;
  repositories?: Reference[];
}

export interface Actor extends Entity {
  kind?: string;
  external?: boolean;
}

export interface Interface extends OwnedEntity {
  provider: Reference;
  protocol?: string;
  version?: string;
  [member: string]: unknown;
}

export type InteractionPattern =
  | 'request-response'
  | 'one-way'
  | 'publish-subscribe'
  | 'point-to-point'
  | 'streaming'
  | 'batch'
  | 'polling'
  | 'callback';

export interface DataAccess extends Extensions {
  table: Reference;
  mode: 'read' | 'write' | 'read-write';
  columns?: string[];
  description?: Markdown;
}

export interface Interaction extends Entity {
  source: Reference;
  target: Reference;
  style?: 'synchronous' | 'asynchronous';
  protocol?: string;
  technologies?: Technology[];
  pattern?: InteractionPattern;
  dataFlow?: 'to-target' | 'to-source' | 'both';
  uses?: Reference[];
  correlatesWith?: Reference;
  dataAccess?: DataAccess[];
}

// Deployment ----------------------------------------------------------------------------------

export interface Environment extends Entity {
  kind?: string;
}

export interface Resource extends OwnedEntity {
  kind?: string;
  environment?: Reference;
  parent?: Reference;
  system?: Reference;
  technologies?: Technology[];
  provider?: string;
  infrastructureNames?: string[];
  instances?: number;
}

export interface Endpoint extends Extensions {
  /** An endpoint has a URL or, from 1.1 on, a command that starts a local server. */
  url?: string;
  /** From 1.1 on. */
  command?: string;
  /** From 1.1 on. */
  transport?: string;
  interface?: Reference;
  variables?: Record<string, { default: string; enum?: string[]; description?: Markdown }>;
}

export interface HealthCheck extends Extensions {
  name: string;
  url: string;
  interval?: number;
  timeout?: number;
}

export interface Deployment extends OwnedEntity {
  component?: Reference;
  system?: Reference;
  environment?: Reference;
  resources?: Reference[];
  version?: string;
  instances?: number;
  endpoints?: Endpoint[];
  healthChecks?: HealthCheck[];
}

// Operations ----------------------------------------------------------------------------------

export interface LogWriter extends Extensions {
  subject: Reference;
  value?: string;
}

export interface LogLocation extends Presence, Extensions {
  name: string;
  url?: string;
}

export interface LogSource extends Entity {
  writers: LogWriter[];
  kind?: string;
  format?: string;
  platform?: string;
  storage?: string;
  field?: string;
  locations?: LogLocation[];
}

// Source --------------------------------------------------------------------------------------

export interface Repository extends OwnedEntity {
  url?: string;
  kind?: string;
  defaultBranch?: string;
}

// Data ----------------------------------------------------------------------------------------

/** The members of the named inner objects of the data module. */
export interface Inner extends Named, Presence, Extensions {}

export interface StoreEnum extends Inner {
  name: string;
  schema?: string;
  description?: Markdown;
  values: ({ name: string; description?: Markdown } & Extensions)[];
}

export interface DataStore extends OwnedEntity {
  kind?: string;
  engine?: string;
  engineVersion?: string;
  provider?: Reference;
  enums?: StoreEnum[];
}

export interface Check extends Inner {
  expression: string;
}

export interface ColumnItem extends Extensions {
  type: string;
  description?: Markdown;
  nullable?: boolean;
  fields?: Column[];
  items?: ColumnItem;
  properties?: Record<string, unknown>;
}

export interface Column extends Inner {
  name: string;
  type: string;
  description?: Markdown;
  nullable?: boolean;
  unique?: boolean;
  autoIncrement?: boolean;
  default?: string | number | boolean | null;
  defaultExpression?: string;
  checks?: Check[];
  fields?: Column[];
  items?: ColumnItem;
  properties?: Record<string, unknown>;
}

export interface PrimaryKey extends Inner {
  columns: string[];
  type?: string;
  description?: Markdown;
}

export interface UniqueKey extends Inner {
  columns: string[];
  description?: Markdown;
}

export type IndexPart =
  string | ({ column?: string; expression?: string; order?: 'asc' | 'desc' } & Extensions);

export interface Index extends Inner {
  columns: IndexPart[];
  unique?: boolean;
  type?: string;
  description?: Markdown;
}

export type ReferentialAction = 'cascade' | 'restrict' | 'set-null' | 'set-default' | 'no-action';

export interface Relation extends Inner {
  columns: string[];
  table: Reference;
  targetColumns?: string[];
  description?: Markdown;
  cardinality?: 'many-to-one' | 'one-to-many' | 'one-to-one' | 'many-to-many';
  optional?: 'source' | 'target' | 'both';
  enforced?: boolean;
  onDelete?: ReferentialAction;
  onUpdate?: ReferentialAction;
  /** From 1.1 on. */
  tags?: string[];
  properties?: Record<string, unknown>;
}

export interface Derivation extends Inner {
  from: ({ table: Reference; sourceColumns?: string[]; columns?: string[] } & Extensions)[];
  description?: Markdown;
  /** From 1.1 on. */
  tags?: string[];
  properties?: Record<string, unknown>;
}

/** The structure of a table: what a table and a table structure of a snapshot have. */
export interface Structure {
  schema?: string;
  kind?: string;
  columns?: Column[];
  primaryKey?: PrimaryKey;
  uniqueKeys?: UniqueKey[];
  indexes?: Index[];
  checks?: Check[];
  relations?: Relation[];
}

export interface Table extends OwnedEntity, Structure {
  store: Reference;
  domain?: Reference;
  lineage?: Derivation[];
  records?: { rows: Record<string, unknown>[]; example?: boolean } & Extensions;
}

export interface TableStructure extends Structure, Extensions {
  table?: Reference;
  name?: string;
}

export type SnapshotOrigin = 'expected' | 'captured' | 'documented' | 'inferred';

export interface DataSnapshot extends Entity {
  store: Reference;
  origin: SnapshotOrigin;
  environment?: Reference;
  capturedAt?: DateTime;
  revision?: string;
  enums?: StoreEnum[];
  tables?: TableStructure[];
}

// Knowledge -----------------------------------------------------------------------------------

export interface Source extends Entity {
  /** Known values: repository, document, person, tool, observation. */
  kind?: string;
  url?: string;
  repository?: Reference;
  path?: string;
  revision?: string;
  version?: string;
  document?: Reference;
  author?: Reference;
  capturedAt?: DateTime;
  derivedFrom?: Reference;
}

// Documents -----------------------------------------------------------------------------------

export interface Document extends OwnedEntity {
  format?: string;
  formatVersion?: string;
  version?: string;
  mediaType?: string;
  content?: string;
  url?: string;
  source?: CodeLocation;
}

// Flows ---------------------------------------------------------------------------------------

export interface Retry extends Extensions {
  maxAttempts?: number;
  backoff?: string;
  description?: Markdown;
}

export interface FailurePath extends Extensions {
  description?: Markdown;
  steps: Step[];
}

interface StepMembers extends Presence, Extensions {
  id?: string;
  description?: Markdown;
  properties?: Record<string, unknown>;
}

export interface InteractionStep extends StepMembers {
  kind: 'interaction';
  interaction: Reference;
  leg?: 'request' | 'response';
  asyncBoundary?: boolean;
  retry?: Retry;
  onFailure?: FailurePath;
}

export interface ActionStep extends StepMembers {
  kind: 'action';
  performer: Reference;
  asyncBoundary?: boolean;
  retry?: Retry;
  onFailure?: FailurePath;
}

export interface ChoiceStep extends StepMembers {
  kind: 'choice';
  inclusive?: boolean;
  branches: ({ condition: string; default?: boolean; steps?: Step[] } & Extensions)[];
}

export interface ParallelStep extends StepMembers {
  kind: 'parallel';
  branches: ({ name?: string; steps: Step[] } & Extensions)[];
}

export interface WaitStep extends StepMembers {
  kind: 'wait';
  message?: Reference;
  timeout?: string;
  onTimeout?: FailurePath;
}

export interface SubflowStep extends StepMembers {
  kind: 'subflow';
  flow: Reference;
}

export interface EndStep extends StepMembers {
  kind: 'end';
  outcome: 'success' | 'failure' | 'cancelled';
}

export type Step =
  InteractionStep | ActionStep | ChoiceStep | ParallelStep | WaitStep | SubflowStep | EndStep;

export interface Phase extends Extensions {
  id: string;
  name: string;
  title?: string;
  description?: Markdown;
  start: string;
}

export interface Flow extends OwnedEntity {
  domain?: Reference;
  trigger?: Markdown;
  startedBy?: Reference[];
  steps: Step[];
  phases?: Phase[];
}

// Glossary ------------------------------------------------------------------------------------

/** Labels and texts in a further language. From 1.1 on. */
export interface Translation extends Extensions {
  language: string;
  name?: string;
  aliases?: string[];
  summary?: Markdown;
  description?: Markdown;
  notes?: Markdown[];
}

/** Those of a term, which has more texts. From 1.1 on. */
export interface TermTranslation extends Translation {
  abbreviation?: string;
  hiddenLabels?: string[];
  definition?: Markdown;
  usage?: Markdown;
  history?: Markdown;
  editorialNote?: Markdown;
  examples?: string[];
}

export interface Glossary extends OwnedEntity {
  domain?: Reference;
  reviewers?: Reference[];
  exclusive?: boolean;
  /** From 1.1 on. */
  notes?: Markdown[];
  /** From 1.1 on. */
  translations?: Translation[];
}

export interface Topic extends Entity {
  glossary?: Reference;
  parent?: Reference;
  /** From 1.1 on. */
  notes?: Markdown[];
  /** From 1.1 on. */
  translations?: Translation[];
  /** The members of the topic in order. From 1.1 on. */
  memberOrder?: Reference[];
}

export interface Term extends OwnedEntity {
  glossary?: Reference;
  definition?: Markdown;
  abbreviation?: string;
  notation?: string;
  hiddenLabels?: string[];
  history?: Markdown;
  editorialNote?: Markdown;
  usage?: Markdown;
  examples?: string[];
  /** From 1.1 on. */
  notes?: Markdown[];
  /** From 1.1 on. */
  translations?: TermTranslation[];
  topics?: Reference[];
  scope?: 'common' | 'industry' | 'company';
  level?: 'basic' | 'intermediate' | 'advanced' | 'expert';
  status?: 'draft' | 'in-review' | 'approved' | 'deprecated' | 'rejected';
  reviewers?: Reference[];
  broader?: Reference[];
  related?: Reference[];
  parts?: Reference[];
  validValues?: Reference[];
  antonyms?: Reference[];
  replacedBy?: Reference[];
  matches?: ({
    uri: string;
    kind?: 'exact' | 'close' | 'broader' | 'narrower' | 'related';
    vocabulary?: string;
  } & Extensions)[];
  about?: Reference[];
}

// Modules DomainMap does not show -------------------------------------------------------------

/** An entity of the contracts or views modules, which DomainMap does not show. */
export interface OtherEntity extends Entity {
  [member: string]: unknown;
}

// The model -----------------------------------------------------------------------------------

export type Collection<T> = Record<Id, T>;

export interface OecmModel extends Extensions {
  $schema?: string;
  oecm: '1.0' | '1.1';
  id?: string;
  name?: string;
  title?: string;
  language?: string;
  description?: Markdown;
  links?: Link[];
  formats?: Record<string, unknown>;
  revision?: string;
  generatedAt?: DateTime;
  generator?: { name: string; version?: string } & Extensions;
  reliabilityRules?: Record<string, unknown>;
  namespace?: string;
  models?: unknown[];
  /** What the nested models say about themselves, in the normalized form. */
  nestedModels?: Record<string, unknown>[];
  relationships?: Collection<Relationship>;
  domains?: Collection<Domain>;
  groups?: Collection<Group>;
  people?: Collection<Person>;
  systems?: Collection<System>;
  components?: Collection<Component>;
  actors?: Collection<Actor>;
  interfaces?: Collection<Interface>;
  interactions?: Collection<Interaction>;
  environments?: Collection<Environment>;
  resources?: Collection<Resource>;
  deployments?: Collection<Deployment>;
  logSources?: Collection<LogSource>;
  repositories?: Collection<Repository>;
  dataStores?: Collection<DataStore>;
  tables?: Collection<Table>;
  dataSnapshots?: Collection<DataSnapshot>;
  types?: Collection<OtherEntity>;
  operations?: Collection<OtherEntity>;
  messages?: Collection<OtherEntity>;
  channels?: Collection<OtherEntity>;
  securitySchemes?: Collection<OtherEntity>;
  sources?: Collection<Source>;
  flows?: Collection<Flow>;
  documents?: Collection<Document>;
  views?: Collection<OtherEntity>;
  styles?: Collection<OtherEntity>;
  /** From 1.1 on. */
  aiResources?: Collection<OtherEntity>;
  glossaries?: Collection<Glossary>;
  topics?: Collection<Topic>;
  terms?: Collection<Term>;
}
