// Profile images for The Office. Clients: an uploaded logo, else their website's icon, else
// initials. Team: an uploaded photo, else initials. Website snapshots are fetched by the
// browser from WordPress's public screenshot service; icons from Google's favicon service.
// Uploads go to the public "ag-avatars" bucket (staff write only).

export const BUCKET = 'ag-avatars';
const host = w => String(w || '').trim().replace(/^[a-z]+:\/\//i, '').replace(/^www\./i, '').split(/[\/?#]/)[0].toLowerCase();
export const siteUrl = w => { const x = String(w || '').trim(); return x ? (/^https?:\/\//i.test(x) ? x : 'https://' + x) : ''; };
export const faviconUrl = w => host(w).includes('.') ? 'https://www.google.com/s2/favicons?sz=128&domain=' + encodeURIComponent(host(w)) : '';
export const snapshotUrl = (w, width = 640) => host(w).includes('.') ? 'https://s.wordpress.com/mshots/v1/' + encodeURIComponent(siteUrl(w)) + '?w=' + width : '';
export const initials = name => String(name || '?').replace(/[^A-Za-z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?';

// image: uploaded logo/photo URL. website: used for the icon fallback. Falls back to initials
// if an image fails to load.
export function avatarHtml({ name, image, website, size = 40, h, photo = false }) {
 const src = /^https:\/\//.test(image || '') ? image : faviconUrl(website);
 const box = 'class="avatar" style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.38) + 'px"';
 const text = '<span class="avatar-initials">' + h(initials(name)) + '</span>';
 return '<span ' + box + ' aria-hidden="true">' + (src ? '<img' + (photo ? ' class="photo"' : '') + ' src="' + h(src) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : '') + text + '</span>';
}

// Uploads an image and returns its public URL. folder: 'clients' or 'team'.
export async function uploadAvatar(supabase, folder, id, file) {
 if (!file || !/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) throw new Error('Choose a PNG, JPG, WebP or GIF image.');
 if (file.size > 3 * 1024 * 1024) throw new Error('Images must be 3 MB or smaller.');
 const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'png';
 const path = folder + '/' + id + '-' + Date.now() + '.' + ext;
 const { error } = await supabase.storage.from(BUCKET).upload(path, file, { upsert: false, contentType: file.type, cacheControl: '3600' });
 if (error) throw error;
 return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

// Opens a file picker and resolves with the chosen file (or null).
export function pickImage() {
 return new Promise(resolve => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/png,image/jpeg,image/webp,image/gif'; i.onchange = () => resolve(i.files?.[0] || null); i.click(); });
}
