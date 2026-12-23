export function AvatarContent({ name, photoUrl }: { name: string; photoUrl: string }) {
  return photoUrl ? (
    <img className="profile-photo-image" src={photoUrl} alt="" />
  ) : (
    <>{Array.from(name.trim() || 'Your workspace')[0].toUpperCase()}</>
  );
}
