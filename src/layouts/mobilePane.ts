/**
 * Which single pane a phone shows for a route (tablets show the list and the
 * editor together, #832). A tag filter (`/?tag=x`) or a saved search (`/?search=id`)
 * has no folder but still shows the note list.
 */
export function getMobilePane({
    folderId,
    noteId,
    tag,
    savedSearchId,
}: {
    folderId?: string;
    noteId?: string;
    tag?: string | null;
    savedSearchId?: string;
}): 'sidebar' | 'list' | 'editor' {
    if (noteId) return 'editor';
    if (folderId || tag || savedSearchId) return 'list';
    return 'sidebar';
}

/**
 * The phone's New note button (#878) shows on home and on a note list (not Trash,
 * Archive or Shared, #853), and hides while a sheet or dialog is open or a text field has focus.
 */
export function showNewNoteFab({
    isPhone,
    pane,
    isManagementView,
    isShared,
    overlayOpen,
    textFieldFocused,
}: {
    isPhone: boolean;
    pane: 'sidebar' | 'list' | 'editor';
    isManagementView: boolean;
    isShared: boolean;
    overlayOpen: boolean;
    textFieldFocused: boolean;
}): boolean {
    if (!isPhone || overlayOpen || textFieldFocused) return false;
    return pane === 'sidebar' || (pane === 'list' && !isManagementView && !isShared);
}
