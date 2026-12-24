-- Ensure promo-banners supports MP4/WebM videos up to 25MB and product-images is public for already-uploaded CFD banners.
UPDATE storage.buckets
SET public = true,
    file_size_limit = 26214400,
    allowed_mime_types = ARRAY['image/jpeg','image/jpg','image/png','image/webp','video/mp4','video/webm']
WHERE id = 'promo-banners';

UPDATE storage.buckets
SET public = true
WHERE id = 'product-images';
