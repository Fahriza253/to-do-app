# Todo app glossary

Shared vocabulary for this repository. User-facing product terms match [docs/PRODUCT.md](docs/PRODUCT.md) section 3. UI labels and translations also follow [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) section 10.

## Product terms (summary)

| Term | Meaning |
| --- | --- |
| Group | Optional sidebar folder that contains lists. |
| List | Named container for tasks; may sit at the root or inside a group. |
| Task | Main to-do item; may exist without a list. |
| Step | Checklist line inside a single task. |
| Smart view | Built-in screen (Tasks, Today, Upcoming, Trash), not user-created. |

For full definitions (soft delete, purge, reminders, due dates), see PRODUCT.md section 3.

## Implementation and UX terms

**Task container**  
A **List** or **Group** in the sidebar: anything that organizes tasks without being a task itself.

**List**  
A **Task container** that holds tasks directly, at the root or under a **Group**.  
_Avoid:_ folder, category

**Group**  
A collapsible **Task container** that holds zero or more **Lists**.  
_Avoid:_ section, folder

**Inline rename**  
The label becomes an in-place text field in the sidebar tree (not a separate dialog).  
_Avoid:_ rename menu, rename modal

**Activation intent**  
What the app decides the user meant from a click or key press: open a list, toggle a group, or start inline rename.

**Rename intent**  
**Activation intent** for editing the name (double-click or F2), not the primary single-click action.

**Workspace session**  
The current UI context: open view or list, selected task detail, active search, and any undo snackbar in flight.  
_Avoid:_ app state, controller, store

**Backup payload**  
Schema-versioned export of groups, lists, tasks, steps, and settings for backup or transfer.  
_Avoid:_ dump, export blob, raw data

**Merge import**  
Combine a **backup payload** with existing data by entity id; when both sides have the same id, the newer `updatedAt` wins. Items only on one side are kept.  
_Avoid:_ sync, append import

**Replace import**  
After validation and explicit confirmation, replace all local data with the imported **backup payload**.  
_Avoid:_ overwrite, reset import