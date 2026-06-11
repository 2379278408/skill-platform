# ADR 0002: File Storage Strategy

## Status
Accepted

## Context
The Skill Platform needs to store two types of files:
1. **Skill packages**: ZIP files containing AI agent skills with metadata
2. **General files**: Arbitrary files uploaded through the FTP service

Requirements include:
- Efficient storage and retrieval
- File integrity verification  
- Version control for skill packages
- Scalability for large deployments
- Simplicity for self-hosted deployments

## Decision
Use a hybrid storage approach combining local filesystem storage with database metadata:

### Skill Package Storage
- **File location**: `uploads/{file_hash}.zip`
- **Naming strategy**: Use SHA256 hash of file content as filename
- **Benefits**: 
  - Automatic deduplication (identical files share same hash)
  - Integrity verification (hash can be recalculated and compared)
  - Immutable storage (files never change once stored)

### General File Storage  
- **File location**: `uploads/ftp/{timestamp}-{random}-{original_name}`
- **Naming strategy**: Timestamp + random suffix + original filename
- **Benefits**:
  - Preserves original filenames for user recognition
  - Prevents naming conflicts with timestamp+random prefix
  - Maintains file extension for proper MIME type detection

### Metadata Storage
- **Database**: SQLite with tables for skills, uploads, and file metadata
- **Metadata includes**: 
  - File hash, size, MIME type
  - Original filename, upload timestamp  
  - User/permission context
  - Version information (for skills)

### Directory Structure
```
skill-platform/
├── uploads/                 # All uploaded files
│   ├── ftp/                # General FTP files
│   └── {hash}.zip          # Skill packages (named by hash)
├── data/skills.db          # SQLite database with metadata
└── logs/                   # Application logs
```

## Consequences

### Positive
- **Simplicity**: No external dependencies required for basic deployment
- **Performance**: Local filesystem provides fast access
- **Reliability**: SQLite is proven, reliable, and requires minimal maintenance
- **Portability**: Entire system can be backed up with simple file copy
- **Cost effective**: No cloud storage costs for self-hosted deployments

### Negative
- **Scalability limits**: Single server deployment limits horizontal scaling
- **Backup complexity**: Requires coordination between files and database
- **Storage management**: No automatic cleanup of unused files

### Mitigations
- **Backup script**: Included `backup.js` script handles coordinated backup
- **Future extensibility**: Architecture allows pluggable storage backends
- **Cleanup utilities**: Admin interface can identify and remove orphaned files
- **Cloud migration path**: Storage abstraction allows future S3/GCS integration