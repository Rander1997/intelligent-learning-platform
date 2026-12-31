-- Allow the private bucket to store Rander's checksummed editable PDF archive format.
update storage.buckets
set allowed_mime_types = array[
  'application/pdf',
  'application/json',
  'application/vnd.rander.editable-pdf-backup+json',
  'image/png',
  'image/jpeg',
  'image/webp'
]
where id = 'learner-files'
  and public = false;
