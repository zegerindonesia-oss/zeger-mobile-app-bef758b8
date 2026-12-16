# Financial report rules
- Non-journal profit/loss reports add posted manual/bank expense journals via report_journal_expenses; auto-synced expense journals are excluded because source expenses are already counted. Branch/date/tenant scopes prevent duplicated or misplaced costs.
- Profit/loss reports render the fixed post list in expense-posts.ts (zero posts included) and add cashier cash-out via report_cashier_expenses into the daily operational post, because owners read the statement as a standard chart and finance roles cannot read cashier movements directly.
- Read-only partner report roles read paid app sales through report_can_view_branch inside pos_paid_app_history (own outlet, no customer phone); never widen pos_can_handle_branch for reports, because it also authorizes order handling.
- The outlet statement PDF is built from outletStatementLines, the same lines the screen totals use, so print and screen cannot drift apart.

- Master Excel parsing stays in master-excel.ts; direct variant/recipe/WIP import and all-in-one variant import share it so codes, quantities and defaults resolve consistently.
