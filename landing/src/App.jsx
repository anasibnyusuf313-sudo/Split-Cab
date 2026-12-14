// Where each app lives. Locally these defaults work; when deployed, set the VITE_*_URL variables.
// Local: separate ports. Deployed as one site: the apps live under /passenger/, /driver/, /admin/.
const LOCAL = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const URLS = {
  passenger: import.meta.env.VITE_PASSENGER_URL || (LOCAL ? 'http://localhost:5173' : '/passenger/'),
  driver: import.meta.env.VITE_DRIVER_URL || (LOCAL ? 'http://localhost:5174' : '/driver/'),
  admin: import.meta.env.VITE_ADMIN_URL || (LOCAL ? 'http://localhost:5175' : '/admin/')
};

const PASSENGER = [
  ['Find matching rides', 'Get matched with people going your way, at your time.'],
  ['Fair fare split', 'Pay only your share, worked out automatically.'],
  ['Live ride status', 'See when a driver accepts and when your ride starts.'],
  ['Safer travel', 'Every driver is verified before going online.']
];
const DRIVER = [
  ['Fill every seat', 'Take several passengers on one trip and earn more.'],
  ['Full route up front', 'See every pickup and drop before you accept.'],
  ['Seat management', 'Know exactly how many seats are taken and free.'],
  ['Earnings dashboard', 'Track daily and total earnings in one place.']
];
const STEPS = [
  ['1', 'Choose your route', 'Pick where you are and where you are going.'],
  ['2', 'Match and share', 'We find people travelling the same way, at the same time.'],
  ['3', 'Ride and split', 'A verified driver picks everyone up. Each rider pays their share.']
];

function Logo() {
  return (
    <span className="logo">
      <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
        <circle cx="13" cy="17" r="10" fill="#ffc933" />
        <circle cx="21" cy="17" r="10" fill="#fff" fillOpacity=".92" />
        <path d="M17 8.4a10 10 0 0 1 0 17.2 10 10 0 0 1 0-17.2z" fill="#12161c" />
      </svg>
      Split-Cab
    </span>
  );
}

function Features({ items }) {
  return <ul className="feat">{items.map(([t, d]) => <li key={t}><b>{t}</b><span>{d}</span></li>)}</ul>;
}

export default function App() {
  return (
    <>
      <header className="nav">
        <Logo />
        <span className="grow" />
        <a className="btn line" href={URLS.driver}>Driver login</a>
        <a className="btn" href={URLS.passenger}>Passenger login</a>
      </header>

      <main>
        <section className="hero">
          <div>
            <p className="eyebrow">Shared cabs, split fares</p>
            <h1>Ride together.<br /><em>Save together.</em></h1>
            <p className="lead">Split-Cab matches you with people travelling the same way, so everyone gets there for less. No more empty seats, no more paying for a whole cab alone.</p>
            <div className="cta">
              <a className="btn big" href={URLS.passenger}>Book a ride</a>
              <a className="btn big line" href={URLS.driver}>Drive with us</a>
            </div>
          </div>

          <div className="mock" aria-hidden="true">
            <div className="mock-top"><span className="chip">Shared ride</span><span className="live">Matched</span></div>
            <div className="route">
              <span className="dot a" /><span className="path" /><span className="dot b" />
              <div className="stops"><b>Esplanade</b><b>Salt Lake Sector V</b></div>
            </div>
            <div className="riders">
              {[['A', 'Asha'], ['R', 'Rohan'], ['M', 'Meera']].map(([i, n]) => (
                <div key={n} className="rider"><span className="av">{i}</span>{n}<em>₹155</em></div>
              ))}
            </div>
            <div className="save"><span>Riding alone</span><s>₹420</s><b>You pay ₹155</b></div>
            <small>Example fares</small>
          </div>
        </section>

        <section className="roles">
          <article className="role">
            <h2>For passengers</h2>
            <p>Travel across the city for a fraction of the price.</p>
            <Features items={PASSENGER} />
            <a className="btn" href={URLS.passenger}>Passenger login or sign up</a>
          </article>
          <article className="role dark">
            <h2>For drivers</h2>
            <p>Turn every trip into a full cab.</p>
            <Features items={DRIVER} />
            <a className="btn" href={URLS.driver}>Driver login or register</a>
          </article>
        </section>

        <section className="how">
          <h2>How it works</h2>
          <div className="steps">
            {STEPS.map(([n, t, d]) => <div key={n} className="step"><span>{n}</span><b>{t}</b><p>{d}</p></div>)}
          </div>
        </section>
      </main>

      <footer>
        <Logo />
        <span className="grow" />
        <small>Ride Together, Save Together</small>
        <a className="staff" href={URLS.admin}>Staff login</a>
      </footer>
    </>
  );
}
