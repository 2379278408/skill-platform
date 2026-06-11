# ADR 0004: Rate Limiting Strategy

## Status
Accepted

## Context
The Skill Platform is exposed to the internet and needs protection against:
- Brute force attacks on authentication endpoints
- API abuse and denial of service attacks  
- Resource exhaustion from excessive requests
- Automated scraping or data harvesting

Rate limiting is essential for security and availability, but must be balanced against legitimate usage patterns.

## Decision
Implement multi-tiered rate limiting with different limits for different endpoint categories:

### Rate Limit Tiers

#### Global API Rate Limit
- **Window**: 15 minutes (900 seconds)
- **Limit**: 1000 requests per IP address
- **Scope**: All `/api/v1/*` endpoints
- **Purpose**: Prevent general API abuse and resource exhaustion

#### Authentication Rate Limit  
- **Window**: 15 minutes (900 seconds)
- **Limit**: 20 requests per IP address
- **Scope**: Login, password reset, and session creation endpoints
- **Purpose**: Prevent brute force password attacks

#### Sensitive Operation Rate Limit
- **Window**: 1 hour (3600 seconds)  
- **Limit**: 50 requests per API key
- **Scope**: Skill uploads, API key creation, system modifications
- **Purpose**: Prevent abuse of expensive operations

### Implementation Details
- **Storage**: In-memory store using `express-rate-limit` with memory store
- **Key generation**: 
  - For unauthenticated requests: IP address + user agent
  - For authenticated requests: API key or session ID
- **Response headers**: Include `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`
- **Error response**: Standardized JSON error with retry-after information

### Configuration
Rate limits are configurable via environment variables:
```bash
RATE_LIMIT_WINDOW_MS=900000          # 15 minutes default
RATE_LIMIT_MAX=1000                 # Global limit default  
LOGIN_RATE_LIMIT_MAX=20             # Auth limit default
SENSITIVE_RATE_LIMIT_MAX=50         # Sensitive ops default
```

## Consequences

### Positive
- **Security**: Effective protection against common automated attacks
- **Availability**: Prevents resource exhaustion during traffic spikes
- **Fairness**: Ensures all users get reasonable access to platform resources
- **Configurability**: Limits can be adjusted based on deployment requirements

### Negative
- **Memory usage**: In-memory storage scales with number of unique clients
- **Distributed deployments**: Memory store doesn't work across multiple instances
- **Legitimate bursts**: May block legitimate high-frequency usage patterns

### Mitigations
- **Memory monitoring**: Monitor memory usage in production deployments
- **Future extensibility**: Architecture supports pluggable rate limit stores (Redis, etc.)
- **Graceful degradation**: High limits by default to avoid blocking legitimate usage
- **Clear error messages**: Users understand when they've hit rate limits and how long to wait