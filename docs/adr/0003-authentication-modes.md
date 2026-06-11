# ADR 0003: Authentication Modes

## Status
Accepted

## Context
The Skill Platform serves two distinct user types with different authentication needs:

1. **AI Agents (Machine Users)**: 
   - Access via API endpoints
   - Long-lived credentials
   - Automated, programmatic access
   - Need granular permissions

2. **Human Users (Web UI)**:
   - Access via web browser  
   - Session-based authentication
   - Interactive workflows
   - Need CSRF protection and secure cookies

A single authentication system would be overly complex or insufficiently secure for both use cases.

## Decision
Implement dual authentication modes with separate but integrated systems:

### API Key Authentication (Machine Users)
- **Credential type**: API key tokens (`sk_` prefix)
- **Transport**: HTTP headers (`X-API-Key` or `Authorization: Bearer`)
- **Storage**: Database with hashed keys (bcrypt)
- **Lifespan**: Indefinite until revoked
- **Security**: Rate limiting, audit logging, permission scoping
- **Use case**: AI agent skill downloads, automated uploads

### Session Authentication (Human Users)  
- **Credential type**: Username/password + session cookies
- **Transport**: HTTPS cookies with secure flags
- **Storage**: Server-side session store in database
- **Lifespan**: Configurable expiration (default 24 hours)
- **Security**: CSRF protection, secure/HttpOnly cookies, password hashing
- **Use case**: Web UI administration, manual file management

### Integration Points
- **Shared permissions**: Both systems use the same permission model
- **Unified audit log**: All actions logged with user context
- **Admin interface**: Human users can manage API keys for machine users
- **Rate limiting**: Applied consistently across both authentication modes

### Implementation Details
- **Middleware separation**: Different middleware stacks for `/api/*` vs web routes
- **Database schema**: Unified users table, separate sessions and api_keys tables
- **Password security**: bcrypt with salt for human passwords, bcrypt for API key storage
- **Session security**: Secure, HttpOnly, SameSite=Strict cookies

## Consequences

### Positive
- **Appropriate security**: Each authentication mode optimized for its use case
- **User experience**: Human users get familiar login flow, machines get simple API keys
- **Flexibility**: Can disable either mode independently if needed
- **Auditability**: Clear distinction between human and machine actions in logs

### Negative
- **Implementation complexity**: Two authentication systems to maintain
- **Potential confusion**: Users might not understand when to use which mode
- **Testing overhead**: Need to test both authentication paths thoroughly

### Mitigations
- **Clear documentation**: Separate sections for API vs web usage
- **Consistent error messages**: Same error format regardless of auth mode
- **Shared code**: Common utilities for permission checking and audit logging
- **Comprehensive tests**: Full test coverage for both authentication flows