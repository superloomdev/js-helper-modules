# @superloomdev/js-server-helper-storage-aws-s3

AWS S3 file storage: list, upload, download, delete, copy, move. Lazy-loaded SDK v3. Explicit credentials.

## Type
Server helper. Service-dependent (needs Docker/Garage for emulated, AWS for integration).

## Peer Dependencies
- `@superloomdev/js-helper-utils` - injected as `Lib.Utils`
- `@superloomdev/js-helper-debug` - injected as `Lib.Debug`
- `@superloomdev/js-server-helper-instance` - injected as `Lib.Instance`

## Direct Dependencies
- `@aws-sdk/client-s3` - S3 client + command constructors

## Companion Files
- `s3.config.js` - default config (REGION, KEY, SECRET, ENDPOINT, FORCE_PATH_STYLE, MAX_RETRIES)
- `s3.errors.js` - frozen error catalog (STORAGE_UPLOAD_FAILED, STORAGE_DOWNLOAD_FAILED, STORAGE_NOT_FOUND, STORAGE_DELETE_FAILED, STORAGE_COPY_FAILED, STORAGE_LIST_FAILED, STORAGE_BATCH_UPLOAD_FAILED, STORAGE_BATCH_DELETE_FAILED)
- `s3.validators.js` - config validators singleton

## Loader Pattern (Factory)

```javascript
import storageAwsS3 from '@superloomdev/js-server-helper-storage-aws-s3';

Lib.S3 = storageAwsS3(Lib, { /* config overrides */ });
```

Each loader call returns an independent S3 interface with its own `Lib`, `CONFIG`, and S3 client instance.

## Config Keys
| Key | Type | Default | Required |
|---|---|---|---|
| REGION | String | 'us-east-1' | yes |
| KEY | String | undefined | yes (AWS access key) |
| SECRET | String | undefined | yes (AWS secret key) |
| ENDPOINT | String | undefined | no (set for Garage/LocalStack) |
| FORCE_PATH_STYLE | Boolean | false | no (set true for Garage) |
| MAX_RETRIES | Number | 3 | no |

## Exported Functions (13 total)

All functions accept `instance` as their first argument for request context and performance logging.

### Builders (pure, no I/O - used by executors and custom orchestration)

buildUploadObjectCommand(bucket, key, body, content_type?, metadata?, is_public?) → Object | async:no
  Build PutObject service params. Attaches Metadata and ACL only when provided.

buildGetObjectCommand(bucket, key) → Object | async:no
  Build GetObject service params. { Bucket, Key }

buildDeleteObjectCommand(bucket, key) → Object | async:no
  Build DeleteObject service params. { Bucket, Key }

buildCopyObjectCommand(source_bucket, source_key, dest_bucket, dest_key, is_public?) → Object | async:no
  Build CopyObject service params. CopySource is URL-encoded "bucket/key".

### Command Executors (I/O - execute pre-built params)

runUploadObjectCommand(instance, service_params) → { success, etag, error } | async:yes
  Execute pre-built PutObject command.

runGetObjectCommand(instance, service_params, output_as_string?) → { success, body, content_type, metadata, error } | async:yes
  Execute pre-built GetObject command. Drains stream via SDK v3 transformToByteArray/transformToString.
  On NoSuchKey, returns error.type = 'NOT_FOUND' (log suppressed).

runDeleteObjectCommand(instance, service_params) → { success, error } | async:yes
  Execute pre-built DeleteObject command.

runCopyObjectCommand(instance, service_params) → { success, error } | async:yes
  Execute pre-built CopyObject command. NoSuchKey error log suppressed.

### Convenience (DRY - build + execute internally)

listFiles(instance, bucket, prefix?) → { success, keys, error } | async:yes
  List up to 1000 keys via ListObjectsV2. Prefix optional.

uploadFile(instance, bucket, key, body, content_type?, metadata?, is_public?) → { success, etag, error } | async:yes
  Upload single file. Uses buildUploadObjectCommand + runUploadObjectCommand.

uploadFiles(instance, files) → { success, results, error } | async:yes
  Upload multiple files in parallel via Promise.all. files = [{ bucket, key, body, content_type?, metadata?, is_public? }].
  success=true only when every upload succeeded; results has per-file outcomes.

getFile(instance, bucket, key, output_as_string?) → { success, body, content_type, metadata, error } | async:yes
  Download single file. Uses buildGetObjectCommand + runGetObjectCommand.
  output_as_string=true returns string, otherwise Buffer.

deleteFile(instance, bucket, key) → { success, error } | async:yes
  Delete single file. Uses buildDeleteObjectCommand + runDeleteObjectCommand.

deleteFiles(instance, bucket, keys) → { success, deleted, error } | async:yes
  Delete multiple files with auto 1000-item chunking (AWS DeleteObjects limit).
  Recursive - processes any number of keys.

copyFile(instance, source_bucket, source_key, dest_bucket, dest_key, is_public?) → { success, error } | async:yes
  Copy file within or across buckets. Uses buildCopyObjectCommand + runCopyObjectCommand.

moveFile(instance, source_bucket, source_key, dest_bucket, dest_key, is_public?) → { success, error } | async:yes
  Copy then delete source. Source preserved if copy fails. Delete failure becomes the returned error.

## Patterns
- 3-layer DRY: Builder → Command Executor → Convenience function
- Instance first: every I/O function receives instance for request-level performance tracking
- **Performance logging:** `Lib.Debug.performanceAuditLog` on every I/O function using a local `start_ms` captured at operation entry.
- Lazy loading: SDK loaded on first function call via loadAdapter + initIfNot
- Credentials: explicit KEY + SECRET via config, not implicit env chain
- Stream reading: SDK v3 Body.transformToByteArray() / transformToString() (no manual chunking)
- Batch limits: deleteFiles handles 1000-item AWS limit with recursion
- Garage compatibility: CONFIG.FORCE_PATH_STYLE=true enables path-style addressing
- Error handling: returns { success: false, error: { type, message } } - never throws
- NotFound discrimination: NoSuchKey maps to error.type 'NOT_FOUND' and suppresses log noise
