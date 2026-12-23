# Profile photos

Users can add, replace, or remove a photo in Settings under Personal workspace. The browser crops images to a square and resizes them before upload. The API accepts JPEG and PNG files up to 2 MiB.

Photos are stored in Neon Object Storage. The database holds the current photo reference and version. Existing users keep their initials until they add a photo.

## Storage configuration

The feature is off by default. To enable it, the API needs an existing Neon Object Storage bucket and the following environment values.

| Variable | Value |
| --- | --- |
| `NEON_PHOTO_BUCKET` | Bucket name |
| `NEON_PHOTO_ENDPOINT` or `AWS_ENDPOINT_URL_S3` | Neon S3-compatible endpoint for the bucket |
| `NEON_PHOTO_REGION` or `AWS_REGION` | Region for the bucket |

The photo-specific endpoint and region take precedence when both names are set. The bucket and an endpoint and region must be set together. Standard S3 settings alone do not enable photos. The database migration runs with the application's existing migrations. Until storage is configured, the photo control remains disabled.

The API replaces or removes the database reference before attempting to delete the previous object. A failed cleanup can leave an unreferenced object in storage.
