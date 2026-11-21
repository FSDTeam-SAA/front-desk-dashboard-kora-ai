# Front Desk source coverage

Source design: `Front Desk Dashboard.pdf`, all 35 pages rendered to images and inspected. Binding behavior: NOVYA 00, 07 (especially pages 16�27 and 55), 08, 09 and 10. Screens use the reference's dark reception shell, bottom Settings, subdued borders, compact status pills, violet supporting accents and blue primary controls.

| PDF page | Source screen                        | Implemented route / interpretation                                                                                |
| -------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| 1        | Login                                | `/login`; added forgot-password, verify-otp and reset-password routes using admin authentication patterns         |
| 2        | Overview                             | `/`; live scoped appointments, tasks, processes, attention and shift context                                      |
| 3        | Workflow center                      | `/workflows`; permitted reception templates                                                                       |
| 4        | Active workflows                     | `/workflows`, Active workflows tab; search/filter/pagination                                                      |
| 5        | Start process                        | `/workflows/new`; reviewed process creation                                                                       |
| 6        | Process detail                       | `/workflows/:id`; notes, source navigation, verified completion, cancellation and escalation                      |
| 7        | Approval-required process            | Same detail; owner Request creation; no self-approval or direct customer deletion                                 |
| 8        | Calendar                             | `/calendar`; day/week/list and local-time presentation                                                            |
| 9        | Appointment detail                   | `/calendar/:id`; independent operational appointment state and explicit confirmation                              |
| 10       | New appointment                      | `/calendar/new`; catalog duration/price, staff/location validation and atomic reservations                        |
| 11       | Edit appointment                     | `/calendar/:id/edit`; preserved record ID, optimistic concurrency and atomic capacity move                        |
| 12       | Customers                            | `/customers`; safe contact projection, search/status/sort/pagination                                              |
| 13       | Customer record                      | `/customers/:id`; safe context, notes and canonical appointment history                                           |
| 14       | New customer                         | `/customers/new`; approved contact/preference fields only                                                         |
| 15       | Edit customer                        | `/customers/:id/edit`; stale-write rejection and actor audit                                                      |
| 16       | Inbox                                | `/inbox`; explicitly shared reception chats only; preview before sending                                          |
| 17       | Email                                | `/email`; reception-only email records, compose/preview and truthful failed delivery                              |
| 18       | Front Desk Tasks                     | `/tasks`; shared, assigned-to-me and completed tabs, individual shift and handover                                |
| 19       | Legacy assigned/request/time residue | Canonical operational assigned tasks retained; personal HR, attendance and timesheets excluded under NOVYA 07     |
| 20       | Legacy timesheet content             | Completed operational tasks retained; personal time and absence controls excluded under NOVYA 07                  |
| 21       | Task details                         | `/tasks/:id`; claim, ownership, lifecycle, checklist, notes and handoff                                           |
| 22       | New task                             | `/tasks/new`; shared or personal operational task with valid due date                                             |
| 23       | Office                               | `/office`; document, invoice and reviewed expense entry points                                                    |
| 24       | Documents                            | `/documents`; deliberately desk-visible records only                                                              |
| 25       | Document details                     | `/documents/:id`; content, activity, download and constrained editor                                              |
| 26       | New document                         | `/documents/new`; canonical Office draft with scoped location                                                     |
| 27       | Invoices                             | `/invoices`; existing canonical customer invoice ledger                                                           |
| 28       | Invoice details                      | `/invoices/:id`; issue draft, print/save PDF, cash evidence; no unverified Paid toggle                            |
| 29       | New invoice                          | `/invoices/new`; catalog-priced draft and approved location; no tax override                                      |
| 30       | Expenses                             | `/expenses`; reception-visible expense drafts and review state                                                    |
| 31       | Expense detail                       | `/expenses/:id`; review-only finance state, protected receipt download                                            |
| 32       | Capture expense                      | `/expenses/new`; reviewed fields and authenticated receipt attachment; no automatic approval                      |
| 33       | Kora initial                         | `/kora`; focused operational help; Projects/Editor/Brain residues excluded under NOVYA 07                         |
| 34       | Kora conversation                    | Same route; current operator's in-memory chat and live permitted Calendar/Tasks sources; no shared station memory |
| 35       | Settings                             | `/settings`; identity, password recovery, lock, context and read-only capabilities                                |

Additional technical states include loading, empty, errors, expired session, permission denial, locked station, confirmations, stale records, booking conflicts, failed email delivery, handover preparation and explicit close. Forms preserve their input when mutations fail.

The visual source review is complete. Final browser screenshot comparison of implementation could not be completed: browser access was unavailable and native Chrome approval timed out. Do not treat this inventory as a claim of measured 100% pixel fidelity.
