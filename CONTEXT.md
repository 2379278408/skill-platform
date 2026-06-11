# Skill Platform Domain Language

This document defines the shared language used throughout the Skill Platform codebase.
It helps maintain consistency in naming, reduces verbosity, and improves communication
between developers and AI agents.

## Core Concepts

### Skill Package
A ZIP file containing AI agent skills with `SKILL.md` metadata. Represents a deployable unit of functionality that can be uploaded, versioned, and distributed through the platform.

**Key attributes**: name, version, description, author, tags, file_hash, download_url

### API Key  
Authentication token with granular permissions (`read`/`write`/`delete`/`admin`). Used by AI agents to authenticate API requests and control access to platform resources.

**Key attributes**: key_id, key_value, description, permissions, active, must_change

### FTP Service
File Transfer Protocol-like service for general file management. Provides upload, download, preview, and bulk operations for arbitrary files (not just skill packages).

**Key attributes**: filename, size, modified, path

### Document
Markdown files managed through the platform's document system. Supports real-time collaboration, version history, and rich text editing with preview.

**Key attributes**: id, filename, title, content, updated_at

### User Session
Web-based authentication for human users accessing the admin UI. Uses cookie-based sessions with secure flags and CSRF protection.

**Key attributes**: session_id, user_id, created_at, expires_at

## Naming Conventions

### File Structure
- **Controllers**: `{Resource}Controller.js` (e.g., `SkillController.js`, `FtpController.js`)
- **Services**: `{Domain}Service.js` (e.g., `SkillService.js`)
- **Models**: Defined in `models/index.js` as classes (e.g., `SkillPackage`, `ApiKey`)
- **Middleware**: `{Purpose}Middleware.js` (e.g., `AuthMiddleware.js`, `DocPermissionMiddleware.js`)
- **Config**: `config/{Feature}.js` (e.g., `database.js`, `logger.js`, `metrics.js`)

### Variable Naming
- **API endpoints**: `/api/v1/{resource}` (plural nouns)
- **Database tables**: plural snake_case (`skills`, `api_keys`, `uploads`)
- **JavaScript variables**: camelCase (`skillPackage`, `apiKey`, `ftpService`)
- **CSS classes**: kebab-case (`.skill-card`, `.api-key-list`, `.ftp-file-item`)

### HTTP Methods & Status Codes
- **GET**: Retrieve resources (200 OK, 404 Not Found)
- **POST**: Create resources (201 Created, 400 Bad Request)  
- **PUT**: Update resources (200 OK, 400 Bad Request)
- **DELETE**: Remove resources (200 OK, 404 Not Found)
- **Authentication errors**: 401 Unauthorized
- **Authorization errors**: 403 Forbidden
- **Validation errors**: 400 Bad Request
- **Server errors**: 500 Internal Server Error

## System Boundaries

### Public API Layer (`/api/v1/*`)
- Requires `X-API-Key` header or `Authorization: Bearer <key>` 
- Returns JSON responses with consistent structure: `{ success: boolean, data?: object, error?: string, message?: string }`
- Rate limited and audited for security

### Admin UI Layer (`/*`)
- Requires session authentication via cookies
- Serves HTML/CSS/JS for web interface
- Redirects to `/login` when unauthenticated

### Health & Monitoring Layer (`/health`, `/metrics`)
- Public access for infrastructure monitoring
- `/health`: Basic service status and dependencies
- `/metrics`: Prometheus format metrics for observability

### Static Assets (`/public/*`, `/uploads/*`)
- Serves static files without authentication
- `/public`: Application assets (CSS, JS, images)
- `/uploads`: User-uploaded files (skill packages, FTP files)

## Error Handling Patterns

### Standard Error Response
```json
{
  "success": false,
  "error": "ERROR_CODE",
  "message": "Human readable description",
  "details": { /* optional context */ }
}
```

### Common Error Codes
- `AUTH_INVALID_KEY`: Invalid or missing API key
- `AUTH_INSUFFICIENT_PERMISSIONS`: API key lacks required permissions  
- `VALIDATION_FAILED`: Input validation failed
- `RESOURCE_NOT_FOUND`: Requested resource doesn't exist
- `FILE_UPLOAD_FAILED`: File upload validation or processing failed
- `DATABASE_ERROR`: Database operation failed

## Data Flow Patterns

### Skill Upload Flow
`Client → API Gateway → Auth Middleware → SkillController → SkillService → Database + Filesystem`

### Document Collaboration Flow  
`UI → WebSocket → DocCollaborationController → Real-time sync → Database`

### FTP File Operations
`UI → API Gateway → FtpController → Filesystem operations → Response`

## Testing Conventions

### Test Types
- **Unit tests**: Individual functions and methods (`*.test.js`)
- **Integration tests**: API endpoints and controller logic (`*-test.js`)  
- **E2E tests**: Full user workflows (`e2e-test.js`, `full-e2e-test.js`)

### Test Data
- Use realistic but safe test data
- Clean up test data after each test
- Mock external dependencies when possible

## Security Principles

### Authentication
- Dual auth modes: API keys (machine) + sessions (human)
- Strong password hashing with bcrypt
- Secure cookie configuration with HttpOnly + Secure flags

### Authorization  
- Granular permissions per API key
- Default deny policy
- Audit logging for all sensitive operations

### Input Validation
- Validate all external inputs
- Sanitize file paths to prevent directory traversal
- Restrict file upload types to safe whitelist

### Rate Limiting
- Global API rate limiting
- Stricter limits on authentication endpoints
- IP-based tracking for abuse prevention