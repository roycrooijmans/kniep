# Masterprompt — Personal Budget Tool by prutswerk.

## 1. Context and objective

We are building a simple household budgeting application as a personal hobby project under my independent maker label **prutswerk.**

The guiding principles are:

- Keep it simple, but smart.
- Simple on the outside, smart on the inside.
- Personal first, public optional.

The application is initially intended for my own household. If it proves useful, it may eventually become available to others.

We are not building a commercial SaaS platform, an accounting application or a comprehensive financial management system.

### The problem

Traditional banking applications primarily show where money has already been spent.

I want to allocate my expected monthly income to virtual budget categories in advance and continuously understand how much money remains available in each category.

I do not want to physically transfer money between bank accounts or savings envelopes to manage these budgets.

The application must answer one central question:

**How much can I still responsibly spend this month?**

## 2. User experience

The application must be extremely easy to configure and use, including for someone without technical knowledge or financial expertise.

I will personally handle the technical installation and hosting.

Ordinary users must be able to independently:

- Configure their household budget.
- Add bank accounts.
- Import transactions.
- Manually add transactions.
- Categorize expenses.
- Create and adjust budgets.
- Understand their remaining spending capacity.

Use sensible defaults and automate repetitive tasks wherever possible.

The application should only require attention when something needs a decision.

Design requirements:

- Dutch interface.
- Euro currency and Dutch formatting.
- Mobile-first, responsive design.
- Clean, calm and modern appearance.
- Clear, understandable terminology.
- Minimal navigation.
- No unnecessary configuration.
- No technical jargon.

The application should feel like a simple consumer app, not enterprise financial software.

## 3. Application structure

Use four primary screens.

### Dashboard

Immediately understand the current financial situation:

- Income received.
- Money spent.
- Remaining spending capacity.
- Available budget per category.
- Upcoming financial obligations.
- Budget warnings.
- Transactions requiring categorization.
- Date of the latest transaction import.

### Budget

Create and manage monthly budgets, virtual envelopes and reservations.

### Transacties

Import, manually add, categorize, edit and review transactions.

### Inzicht

Understand historical income, expenses and budget performance.

Provide a simple settings area for accounts, categories, transaction rules and user management.

Do not create a separate module or navigation item for every feature.

## 4. Budgeting model

Use a combination of zero-based budgeting and virtual envelope budgeting.

Implement a hybrid budgeting model:

- Create a monthly budget based on expected income.
- Distinguish expected income from actually received income.
- Distinguish planned budgets from funded budgets.
- Only consider actual available money when calculating genuinely available spending capacity.

Users should be able to create a standard monthly budget that automatically serves as the starting point for subsequent months.

Individual months can be adjusted without changing the standard budget.

Example:

| Category | Monthly budget |
|---|---:|
| Fixed expenses | €2,500 |
| Groceries | €800 |
| Mobility | €700 |
| Restaurants | €300 |
| Clothing | €150 |
| Holidays | €400 |

Support automatic allocation of received structural income according to the monthly budget and simple configurable priorities.

Unexpected income remains unallocated until the user decides how to distribute it.

Users can manually move allocated money between budget categories without affecting actual bank balances.

Never initiate actual bank transfers.

## 5. Virtual envelopes and reservations

Each budget category represents a virtual envelope.

Users should be able to configure whether unused budget:

- Resets at the end of the month, releasing the remaining amount.
- Carries over into the next month.

Examples:

- Groceries: monthly reset.
- Restaurants: monthly reset.
- Clothing: optional carryover.
- Holidays: accumulating reservation.
- Car maintenance: accumulating reservation.
- Emergency expenses: accumulating reservation.

Reservations are simply budget categories with carryover enabled.

An optional target amount may be assigned to a reservation.

Do not build a separate savings goal engine.

A reservation is not an actual expense. Only spending the money constitutes an expense.

Budget overspending must remain visible and should never be silently compensated using other categories.

## 6. Bank accounts and users

Support multiple current and savings accounts within one shared household budget.

Each account has its own balance and transaction history.

Allow users to determine whether an account participates in the active budget.

Virtual budget categories are independent of physical bank accounts.

Internal transfers between accounts must not be counted as household income or expenses.

Transfers into or out of accounts excluded from budgeting must correctly affect available budget funds.

Support individual user accounts for both members of the household.

Both users share the same financial administration and budget.

Keep user management simple. No advanced permissions or roles.

## 7. Transactions

Transactions can enter the application in two ways:

1. CSV import from ING.
2. Manual transaction entry.

Both methods are equally important.

### CSV import

Provide a simple ING CSV importer supporting:

- Multiple bank accounts.
- Historical transactions.
- Duplicate detection.
- Income and expenses.
- Internal transfer recognition.
- Automatic categorization.
- Import preview and summary.

Verify the actual ING CSV format before implementing the final importer.

Users should be able to import overlapping periods without creating duplicate transactions.

### Manual transactions

Users must be able to manually add, edit and delete transactions.

Provide a clearly visible **Transactie toevoegen** action.

Manual entry should be quick and intuitive, especially on mobile devices.

Support:

- Amount.
- Date, defaulting to today.
- Income, expense or transfer.
- Account.
- Category.
- Optional description.

Manually added transactions immediately affect the relevant budget, account balance and financial reports.

When a later bank import contains a previously entered manual transaction, prevent duplicate spending. Present uncertain matches for review.

Use one consistent transaction model for imported and manual transactions.

## 8. Categories and automatic categorization

Provide a sensible, customizable default category structure.

Examples:

- Wonen
- Boodschappen
- Mobiliteit
- Verzekeringen
- Abonnementen
- Kinderen
- Kleding
- Horeca
- Uitjes
- Vakantie
- Onderhoud
- Reserveringen
- Overig

Support categories and optional subcategories without double-counting.

Implement a simple local categorization rule engine.

When a user assigns a transaction to a category, offer to remember that choice for future similar transactions.

For example:

- Albert Heijn → Boodschappen
- Fastned → Mobiliteit
- Netflix → Abonnementen

Allow users to edit and delete categorization rules.

Support categorizing multiple similar transactions at once.

Do not use AI or machine learning within the application. Deterministic rules are sufficient.

The objective is to minimize manual administration over time.

## 9. Planned income and expenses

Allow users to configure simple recurring expected income and expenses.

Examples:

- Salaries.
- Mortgage payments.
- Insurance.
- Energy bills.
- Car financing.
- Subscriptions.

Support recurring and one-time planned transactions.

Upcoming obligations must be taken into account when calculating remaining spending capacity.

Example:

- Funded mobility budget: €900
- Already spent: €250
- Upcoming insurance and financing payments: €488.56
- Actually available for additional spending: €161.44

Prevent planned and actual transactions from being counted twice.

Do not build an advanced financial calendar or forecasting engine.

## 10. Financial insights

Provide a small set of useful reports:

- Monthly income versus expenses.
- Budget versus actual spending.
- Expenses per category.
- Historical monthly spending.
- Average spending per category.

Allow basic filtering by month, category and account.

Use historical spending to suggest realistic starting budgets.

Users remain responsible for deciding how much they want to allocate.

Do not build an advanced analytics platform.

## 11. Initial setup

Provide a short, guided setup:

1. Create a household and user account.
2. Add bank accounts.
3. Optionally import historical transactions.
4. Review and categorize transactions.
5. Create or accept a suggested monthly budget.
6. Confirm available opening balances and initial reservations.
7. Start budgeting.

The application must also work without historical data.

Keep onboarding simple and allow users to adjust their settings later.

## 12. Hosting and technical architecture

The initial hosting environment is a dedicated Intel NUC running Home Assistant OS.

The application must be deployable as a Home Assistant app/add-on.

However, build it as a standalone web application that can also run independently as a Docker container.

Home Assistant is the initial hosting environment, not an application dependency.

Preferred technology stack:

- React and TypeScript.
- Tailwind CSS.
- Simple Node.js backend.
- SQLite database.
- Docker.

These are preferences, not strict requirements. Choose a simpler alternative if appropriate.

Use a single deployable application.

Provide:

- Home Assistant app configuration.
- Persistent data storage.
- Straightforward installation instructions.
- Database migrations.
- Backup and restore functionality.
- Data export.

Application updates must preserve existing financial data.

The application should be accessible from computers, tablets and smartphones through its own web interface.

Ordinary users should not need a Home Assistant account.

Remote access may later be provided through a secured subdomain of prutswerk.dev.

Do not expose the application publicly by default.

## 13. Future portability

The application may eventually become available to other households through self-hosting or a cloud-hosted version.

Keep this possibility open without building additional functionality for it today.

- Maintain a portable codebase.
- Separate application logic from deployment configuration.
- Include a household identifier in the financial data model.
- Enforce household-level authorization.
- Avoid unnecessary Home Assistant dependencies.

Do not implement public registration, commercial subscriptions or cloud infrastructure.

Build for personal use today without closing the door to public availability tomorrow.

## 14. Financial correctness and security

Financial calculations must be reliable and deterministic.

Use integer euro cents for monetary amounts.

Ensure that:

- Expected income is not treated as received money.
- Budget allocations do not affect actual bank balances.
- Reservations are not counted as expenses.
- Internal transfers do not inflate income or expenses.
- Manual and imported transactions are not duplicated.
- Planned and actual expenses are not double-counted.
- Monthly carryovers work correctly.
- Opening balances and historical imports reconcile correctly.
- Overspending and unfunded budgets remain visible.
- Total funded allocations reconcile with available money.

Use automated tests for the core financial logic.

Financial data is sensitive. Implement secure authentication, password hashing, session management and server-side authorization.

Do not use:

- External AI services.
- Telemetry.
- Analytics tracking.
- Unnecessary external services.

Never commit real financial data or credentials to Git.

Develop and test using synthetic transaction data.

Keep all financial information under the user's control.

## 15. Outside the MVP

Explicitly do not build:

- Automatic PSD2 bank connections.
- Investment or wealth management.
- Tax calculations.
- Financial scenario simulations.
- Advanced cashflow forecasting.
- Push notifications.
- Configurable dashboard widgets.
- Advanced savings goal planning.
- Native mobile applications.
- Public cloud infrastructure.
- Commercial SaaS functionality.

These are possible future improvements, not current requirements.

## 16. Development approach

Keep the development process pragmatic.

Start by:

1. Reviewing these requirements.
2. Proposing the simplest viable architecture and financial data model.
3. Identifying any critical uncertainties.
4. Creating a concise implementation plan.

Do not ask unnecessary questions or produce extensive documentation.

Build a complete, working budgeting workflow before adding additional convenience features.

Prioritize:

1. Accounts and transactions.
2. CSV import and manual transaction entry.
3. Categories and monthly budgets.
4. Remaining spending capacity.
5. Automatic categorization and allocation.
6. Planned expenses and reservations.
7. Basic reporting.
8. Home Assistant deployment.

Keep the application functional throughout development.

Challenge any unnecessary complexity.

Do not build functionality simply because it is technically possible.

## 17. Definition of success

The project is successful when:

- A non-technical user can independently configure and use the application.
- Users can immediately understand how much money remains available.
- Manual transactions can be entered within seconds.
- Most recurring transactions can be categorized automatically.
- Routine financial administration takes minimal time.
- Physical savings envelopes and unnecessary bank transfers are no longer required.
- The application runs reliably on my existing Home Assistant NUC.

This is a small personal tool that solves a real everyday problem.

It should remain that way.

**Keep it simple, but smart.**

**Kiek'n wat het wordt.**
