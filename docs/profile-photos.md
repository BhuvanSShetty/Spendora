# Profile photos

Users can add, replace, or remove a photo in Settings under Personal workspace. The browser crops images to a square and resizes them before upload. The API accepts JPEG and PNG files up to 2 MiB.

Photos are stored in Neon Object Storage. The database holds the current photo reference and version. Existing users keep their initials until they add a photo.

## Storage configuration

The feature is off by default. To enable it, the API needs an existing Neon Object Storage bucket and the following environment values.

| Variable | Value |
| --- | --- |
| `NEON_PHOTO_BUCKET` | Bucket name |
| `NEON_PHOTO_ENDPOINT` | Neon S3-compatible endpoint for the bucket |
| `NEON_PHOTO_REGION` | Region for the bucket |

The storage client uses the runtime's standard AWS SDK configuration. All three values must be set together. The database migration runs with the application's existing migrations. Until storage is configured, the photo control remains disabled.

The API replaces or removes the database reference before attempting to delete the previous object. A failed cleanup can leave an unreferenced object in storage.
