# Spec Delta

## Purpose

Lets the owner sign in to AMIR and keeps every owner's products, stock and movements visible and changeable only by that owner.

## ADDED Requirements

### Requirement: Sign in with email and password
The system SHALL let a user sign in with the email and password of an existing account. It SHALL NOT offer public sign-up: accounts are created by the operator.

#### Scenario: Valid credentials
- **WHEN** a user submits the email and password of an existing account on the sign-in page
- **THEN** the system signs them in and shows the inventory

#### Scenario: Wrong credentials
- **WHEN** a user submits an unknown email or a wrong password
- **THEN** the system stays on the sign-in page, says the email or password is wrong without saying which, and keeps the email typed

#### Scenario: No sign-up
- **WHEN** a visitor opens the sign-in page
- **THEN** there is no way to create an account from it

### Requirement: Protected application
The system SHALL show inventory data and accept inventory changes only for a signed-in user. Every page but the sign-in page SHALL require a session.

#### Scenario: Visitor without a session
- **WHEN** a visitor without a session opens any page other than the sign-in page
- **THEN** the system sends them to the sign-in page and shows no inventory data

#### Scenario: Action without a session
- **WHEN** a request to change a product or its stock arrives without a valid session
- **THEN** the system rejects it and changes nothing

#### Scenario: Return after signing in
- **WHEN** a visitor sent to the sign-in page from a protected page signs in
- **THEN** the system takes them back to the page they asked for

### Requirement: Sign out
The system SHALL let a signed-in user sign out, ending their session on that browser.

#### Scenario: Signing out
- **WHEN** a signed-in user signs out
- **THEN** the system ends the session and shows the sign-in page, and protected pages require signing in again

### Requirement: Owner isolation
Every product, inventory record and movement SHALL belong to one owner. The database SHALL refuse to let a user read or change another owner's records, even when the application code asks it to.

#### Scenario: Another owner's products are invisible
- **WHEN** owner A lists or searches products, and owner B has products
- **THEN** none of owner B's products appear

#### Scenario: Another owner's product cannot be changed
- **WHEN** owner A sends a stock change or an edit for a product id that belongs to owner B
- **THEN** the system answers as if the product did not exist and owner B's data is unchanged

#### Scenario: Isolation holds at the database
- **WHEN** a database query runs as owner A without filtering by owner
- **THEN** it returns only owner A's rows
