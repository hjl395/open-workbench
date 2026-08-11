# Metric contract

Define each metric with an ID, business label, operation, source field or numerator and denominator, display format, and deduplication rule.

Supported MVP operations are `sum`, `count`, `count_distinct`, `average`, and `ratio`. Ratio metrics must reference earlier base metrics. A zero denominator returns no value. Filters apply before aggregation.

Never infer ROI, conversion rate, order count, or revenue from a similarly named field without restating the formula for confirmation.
