# ADR 0001: API Key Permissions Model

## Status
Accepted

## Context
The Skill Platform needs to support different types of users with varying levels of access:
- AI agents that only need to download skills (read-only)
- Developers who need to upload and manage skills (read/write)  
- System administrators who need full control (admin)

A granular permission system is required to provide appropriate access control without over-complicating the authentication flow.

## Decision
Implement a role-based permission system for API keys with four distinct permission levels:

### Permission Levels
- **`read`**: Can list skills, get skill details, download files
- **`write`**: Includes `read` + can upload skills, create API keys, upload FTP files
- **`delete`**: Includes `write` + can delete skills, revoke API keys, delete FTP files  
- **`admin`**: Full access to all features including system settings

### Implementation Details
- Permissions are stored as JSON arrays in the `api_keys.permissions` database column
- Each API endpoint specifies the minimum required permission level
- The authentication middleware checks permissions before allowing access
- Admin users bypass permission checks entirely
- Default administrator key has `admin` permissions but requires password change on first use

### Database Schema
```sql
CREATE TABLE api_keys (
  id TEXT PRIMARY KEY,
  key_value TEXT UNIQUE NOT NULL,
  description TEXT,
  permissions TEXT NOT NULL DEFAULT '["read"]', -- JSON array
  active BOOLEAN DEFAULT 1,
  must_change BOOLEAN DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

## Consequences

### Positive
- **Fine-grained access control**: Users get exactly the permissions they need
- **Security by default**: New API keys start with minimal `read` permissions
- **Simple implementation**: Uses existing JSON capabilities in SQLite
- **Backward compatible**: Existing keys continue to work with expanded permissions

### Negative  
- **Permission management overhead**: Users need to understand permission levels
- **Potential confusion**: Multiple permission levels may be overwhelming for simple use cases

### Mitigations
- Clear documentation of permission levels in the UI
- Sensible defaults (most users only need `read` or `write`)
- Admin interface makes permission assignment straightforward