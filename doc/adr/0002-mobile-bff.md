# 2. Use a backend for frontend for the morning report

Date: 2026-12-13

## Status
Accepted

## Context
HealthKit reads and basic statistics can run on the device. Future searches for similar experiences may use services that require private API keys.

## Rationale
A backend for frontend (BFF) keeps the report format independent of service providers and lets us test calculations without a phone. The demo screen depends on a network connection as a result.

## Decision
The BFF calculates the statistics deterministically and returns them with matching mornings to the React Native app. The demo serves only fictional data. Initial HealthKit reads will stay on the device. Only the BFF will hold service keys.

## Consequences
Before transmitting personal data, document the scope, consent, retention, TLS and authentication requirements in a separate decision. A shared secret embedded in the app cannot establish user identity. Revisit the need for a BFF if the report stays entirely on the device.
