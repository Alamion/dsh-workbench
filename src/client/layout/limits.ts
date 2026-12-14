/** Product limits for the pane workspace (stage 2). */
export const MAX_GROUPS = 6;
export const MAX_OPEN_TABS = 12;

/** Whether another pane may be created beside the current layout. */
export const canAddPane = (groups: number): boolean => groups < MAX_GROUPS;

/** Whether another tab may be opened in the layout. */
export const canAddTab = (openTabs: number): boolean => openTabs < MAX_OPEN_TABS;
