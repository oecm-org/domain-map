export {
  aggregateInteractions,
  edgeKey,
  interactionStyle,
  summarizeCounts,
  type AggregatedEdge,
  type Count,
  type InteractionStyle,
} from './aggregate.ts';
export { channelConnections, type ChannelConnection } from './connections.ts';
export {
  contractFieldKey,
  contractOperationFor,
  contractPayloads,
  contractTargetOf,
  describeContracts,
  operationSourceLines,
  type ContractDefinition,
  type ContractDocumentFacts,
  type ContractFacts,
  type ContractFamily,
  type ContractField,
  type ContractFieldName,
  type ContractFieldUse,
  type ContractGap,
  type ContractOperation,
  type ContractOperationKind,
  type ContractOutcome,
  type ContractPayload,
  type ContractStepRef,
  type ContractUse,
} from './contractfacts.ts';
export {
  hasLocator,
  locateTarget,
  referenceClosure,
  targetLabel,
  type LocatedTarget,
} from './contracts.ts';
export {
  compareStructures,
  entityStructures,
  entityUsage,
  hasDifferences,
  ORIGIN_BASIS,
  type StructureDifference,
} from './data.ts';
export {
  allDataAccess,
  allDataLinks,
  componentDataAccess,
  dataUsers,
  describeEntity,
  describeSnapshot,
  describeStore,
  entityAccess,
  entityQualifiedName,
  entityReach,
  flowDataAccess,
  flowsUsing,
  readsData,
  storeOfComponent,
  writesData,
  type AccessFacts,
  type AccessMode,
  type EntityFacts,
  type FieldFacts,
  type FlowAccessFacts,
  type FlowUse,
  type IndexFacts,
  type KeyFacts,
  type LinkFacts,
  type SnapshotFacts,
  type StoreFacts,
} from './datafacts.ts';
export {
  boundaryOf,
  componentPlaces,
  DEPLOYMENT_HOSTING_LABEL,
  DEPLOYMENT_SITE_LABEL,
  describeDeployment,
  placementLabel,
  providerName,
  type ComponentPlace,
  type DeploymentCrossing,
  type DeploymentFacts,
  type DeploymentHosting,
  type DeploymentPlacement,
  type DeploymentResourceNode,
  type DeploymentRow,
  type DeploymentSite,
  type EnvironmentDeployment,
} from './deployfacts.ts';
export { describeDomain, type DomainFacts, type DomainLink } from './domainfacts.ts';
export { flattenSteps, flowsInvolving, stepComponents, type FlowStepEntry } from './flows.ts';
export {
  componentCoverage,
  COVERAGE_LEVELS,
  coverageStatus,
  interactionCoverage,
  sourceAgeInDays,
  type Coverage,
  type CoverageStatus,
} from './coverage.ts';
export {
  componentFits,
  componentMatches,
  filtersInteractions,
  interactionInEnvironment,
  interactionMatches,
  interactionTouches,
  isBackground,
  type FilterContext,
  type ModelFilter,
} from './filter.ts';
export {
  flashcardRows,
  GLOSSARY_LEVELS,
  GLOSSARY_SCOPES,
  glossaryTopics,
  quizRows,
  termReach,
  toCsv,
  type GlossaryGrade,
  type GlossaryLevel,
  type GlossaryScope,
  type TermReach,
} from './glossary.ts';
export {
  EXPORT_PROTOCOL_VERSION,
  GLOSSARY_EXPORT_FORMATS,
  glossaryExportTitle,
  parseIntegrations,
  readExportReply,
  type ExportMessage,
  type ExportReply,
  type GlossaryExportFormat,
  type Integration,
} from './integrations.ts';
export {
  environmentsOf,
  existsIn,
  flowInEnvironment,
  inSomeEnvironments,
  type Presence,
} from './environments.ts';
export { componentLogs, type ComponentLog } from './logs.ts';
export { componentInventory, type InventoryRow } from './inventory.ts';
export { buildModel, type DatasetModel } from './model.ts';
export {
  checkPhases,
  flowPhases,
  type FlowPhase,
  type FlowPhases,
  type PhaseProblem,
} from './phases.ts';
export {
  componentLabel,
  interactionsBetween,
  neighborhood,
  type Neighborhood,
  type NeighborhoodOptions,
  type PairInteractions,
} from './navigation.ts';
export {
  createSearchIndex,
  type SearchIndex,
  type SearchResult,
  type SearchResultType,
} from './search.ts';
export {
  describeSite,
  NO_DOMAIN_PAGE,
  SITE_FAMILIES,
  type SiteFacts,
  type SiteFamily,
  type SiteLinkGroup,
  type SitePage,
  type SitePageKind,
} from './site.ts';
export { neighborsOf, pickedComponents, type PickedScope } from './scope.ts';
export { findStep, stepKey, type FoundStep, type StepKey } from './steps.ts';
export { componentVersions, type ComponentVersions, type RunningVersion } from './versions.ts';
export {
  describeSystem,
  type SystemFacts,
  type SystemInteraction,
  type SystemLink,
} from './systemfacts.ts';
export {
  picksTo,
  scenarios,
  stepFacts,
  walk,
  type Decision,
  type Picks,
  type Scenario,
  type ScenarioOptions,
  type StepFacts,
  type Walk,
  type WalkEntry,
  type WalkOptions,
} from './walks.ts';
