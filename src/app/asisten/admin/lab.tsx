import { Redirect, type Href } from 'expo-router';

/** Route lama manajemen lab Asprak dialihkan ke Kelas Saya karena konfigurasi lab kini dikelola Aslab. */
export default function AdminLabsRedirect() {
  return <Redirect href={'/asisten/admin' as Href} />;
}
