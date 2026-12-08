export default function Shell({ title, user, out, children }) {
  return (
    <>
      <header className="top">
        <strong className="brand">Smart Cab</strong>
        <span className="sub">{title}</span>
        <span className="grow" />
        {user && <><span>{user.name}</span><button className="btn ghost" onClick={out}>Log out</button></>}
      </header>
      <main>{children}</main>
    </>
  );
}
