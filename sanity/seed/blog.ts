// The blog: the articles page and its articles, the first four as published.
//
// "One Home, Five Vendors" is Shivanshu's text (2026-11-14). The other three
// were drafted the same day for his review, approved as written (2026-11-19)
// and in search since 2026-11-20. Anything they say about Smarthaus itself is
// from the confirmed list in docs/project-guide.md (claims audit): the visit, the fixed
// itemised price, work in homes already lived in, the record left behind.
// Everything else is general advice and names no figure.
//
// Every picture is the client's approved AI image (2026-12-13), so none is
// marked as stock; installation day's is cropped to its bottom 16:9. The
// living room inside "One Home, Five Vendors" was its main picture until the
// villa replaced it the same day.
import type { ArticleBlock, ArticleNode, BlogPage, Post } from "../../src/sanity/types";
import type { Picture } from "../../src/sanity/localize";

type Draft = Omit<ArticleBlock, "_key" | "children"> & { text: string };
type Piece = Draft | { image: Picture; caption?: string };

const block =
  (style: NonNullable<ArticleBlock["style"]>) =>
  (text: string): Draft => ({
    _type: "block",
    style,
    text,
  });
const p = block("normal");
const h2 = block("h2");
const quote = block("blockquote");
const box = block("callout");
const li = (text: string): Draft => ({ ...p(text), listItem: "bullet", level: 1 });
const image = (picture: Picture, caption?: string): Piece => ({
  image: picture,
  ...(caption ? { caption } : {}),
});

/** "[words](/path)" in a draft's text is a link (row 135). */
const LINK = /\[([^\]]+)\]\(([^)]+)\)/g;

/** A draft's text as spans, each link a span of its own with its own mark. */
function spans(text: string, i: number): Pick<ArticleBlock, "children" | "markDefs"> {
  // split() with two groups: plain, words, path, plain, words, path, ...
  const parts = text.split(LINK);
  const children: ArticleBlock["children"] = [];
  const markDefs: NonNullable<ArticleBlock["markDefs"]> = [];
  const span = (words: string, marks: string[]) =>
    children.push({ _type: "span", _key: `n${i}s${children.length}`, text: words, marks });
  for (let j = 0; j < parts.length; j += 3) {
    if (parts[j]) span(parts[j]!, []);
    if (j + 2 >= parts.length) break;
    const _key = `n${i}l${markDefs.length}`;
    markDefs.push({ _type: "link", _key, href: parts[j + 2]! });
    span(parts[j + 1]!, [_key]);
  }
  return { children, markDefs };
}

/** Portable Text, with the keys Sanity needs: stable, by position. */
function body(pieces: Piece[]): ArticleNode[] {
  return pieces.map((piece, i): ArticleNode => {
    if ("image" in piece) return { _type: "articleImage", _key: `n${i}`, ...piece };
    const { text, ...rest } = piece;
    return { ...rest, _key: `n${i}`, ...spans(text, i) };
  });
}

const AUTHOR = "Sunil Pareek";

export const BLOG_PAGE: BlogPage = {
  seo: {
    title: "Articles on smart homes in Dubai",
    description:
      "Plain advice on planning, installing and living with a smart home in Dubai: networks, security, controls and what to ask before you buy.",
    index: true,
  },
  heading: "Articles",
};

const FIVE_VENDORS: Post = {
  title: "One home, five vendors: the hidden cost of a piecemeal smart home",
  slug: "one-home-five-vendors",
  author: AUTHOR,
  date: "2026-11-05",
  tags: ["Planning", "Security"],
  excerpt:
    "Most smart homes aren’t planned. They pile up one device at a time, and the trouble shows up later.",
  image: {
    src: "/blog/one-home-five-vendors.jpg",
    width: 2560,
    height: 1440,
    alt: "A two-storey villa at dusk seen across its lawn, with rooms lit behind glass doors, a pergola and a lit pool",
  },
  body: body([
    p(
      "Most smart homes in Dubai aren’t designed. They pile up. Cameras go in first, often with the move. A smart lock comes a year later from a different supplier. Then a speaker system, a video doorbell, maybe a thermostat someone picked up on a weekend. Each one works fine by itself. Together, they turn into five apps, five warranties and five companies to call when something stops working.",
    ),
    h2("Where it starts to break"),
    p(
      "The real cost shows up when something goes wrong. The doorbell drops offline and the installer says it’s your Wi-Fi. The network company says it’s the doorbell. The camera supplier says that isn’t their device. Each vendor is responsible for their own piece, so nobody is responsible for the whole home.",
    ),
    p(
      "Then there’s everyday friction. One app for the cameras, another for the lock, a third for the speakers. Each has its own login, its own updates and its own way of doing things. Family members give up and go back to keys and switches. That’s when people decide smart homes are more trouble than they’re worth, when the real problem is how theirs was put together.",
    ),
    image({
      src: "/blog/one-home-five-vendors-living-room.jpg",
      width: 2560,
      height: 1440,
      alt: "A double-height living room at dusk, with a wall panel, tall curtains, a TV on a marble wall and floor speakers",
    }),
    h2("The privacy question nobody asks"),
    p(
      "Every connected device is a door into your home’s network. When devices come from many sources and are set up in a hurry, nobody keeps track of passwords, software updates, or who still has access. A former installer, an old tenant or a forgotten app account can still be connected long after anyone remembers it.",
    ),
    p(
      "A home planned as one system can be secured as one system. One team knows exactly what’s connected, keeps it up to date, and can tell you who can see what. For a family, that clarity matters more than any single feature. A camera you can’t fully trust doesn’t make you feel safer.",
    ),
    h2("What good planning looks like"),
    p(
      "A well-planned system starts the other way round. Before anyone picks a device, someone looks at the whole home: where the cables run, how the network is laid out, which systems need to talk to each other, and who will look after it in five years. It’s the same thinking an architect brings to a building. The decisions you can’t see, made early, decide whether everything you can see works well later.",
    ),
    p(
      "Planning doesn’t mean doing everything at once. Many homeowners start with security and add more over time, and that’s sensible. The difference is that each step fits into a plan instead of sitting on its own. The wiring is ready, the network has room to grow, and the next addition joins what’s already there.",
    ),
    h2("Questions to ask before your next purchase"),
    p(
      "Before you add anything new, ask a few simple questions. Who will install it, and will they still be around in three years? Does it work with what you already have, or does it need yet another app? If it stops working, who is responsible for fixing it, and how quickly?",
    ),
  ]),
  seo: {
    title: "One home, five vendors: the piecemeal cost",
    description:
      "Why a smart home bought one device at a time ends up with five apps and nobody responsible for the whole, and what planning it as one system changes.",
    index: true,
  },
};

const INSTALLATION_DAY: Post = {
  title: "What actually happens on installation day",
  slug: "installation-day",
  author: AUTHOR,
  date: "2026-11-12",
  tags: ["Installation", "Planning"],
  excerpt:
    "Most of the hard decisions are made weeks before anyone arrives. The day itself should be quieter than you expect.",
  image: {
    src: "/blog/installation-day.jpg",
    width: 1817,
    height: 1022,
    alt: "A boxed wall keypad, a drill, a spirit level and a coil of cable on a dust sheet beside a tool bag",
  },
  body: body([
    p(
      "Most people picture installation day as noise, dust and strangers in the house. In a home that has been planned properly, most of the hard decisions were made weeks earlier, and the day itself is quieter than expected.",
    ),
    h2("Before anyone arrives"),
    p(
      "The work starts with a visit. A technician and a technical lead spend about 90 minutes in the home, looking at the cabling, the network and whatever is already installed. The price that follows is fixed and itemised, so by installation day you already know what is going in, where it goes and what it costs.",
    ),
    p(
      "That visit is also where the awkward questions get answered. Which walls can be opened and which cannot. Where the equipment will live. What stays and what is replaced. None of that should be decided with a drill in someone’s hand.",
    ),
    h2("The first hours: cables and the cabinet"),
    p(
      "The least visible work comes first. Cables are run or checked, and the equipment that runs the home is fitted in one place, usually a cabinet or a cupboard close to the network. This is the part nobody photographs, and it decides how reliable everything else will be.",
    ),
    p(
      "Most of our jobs are in homes people are already living in, so the work is planned around the household. Anything sound that is already in place is kept, and anything that needs replacing is explained before it is touched.",
    ),
    h2("Devices second, the system third"),
    p(
      "Only then do the visible parts go on the wall: cameras, locks, keypads, speakers and panels. Fitting a device takes minutes. Making it part of one system takes longer. Each one is added to the network, named for the room it is in, and tested from the app and from the wall.",
    ),
    quote("Fitting a device takes minutes. Making it part of one system takes longer."),
    h2("Handover"),
    p(
      "The last step is the easiest one to rush. Everyone who will use the system is shown how, including the people who did not ask for it. You are left with a record of what was installed, where it sits and how it is configured. That record is yours.",
    ),
    h2("What to ask your installer"),
    li("Who will be in my home, and who is in charge on the day?"),
    li("What will be working by the evening, and what will not?"),
    li("Where will the equipment live, and can I see it?"),
    li("What record do I get at the end, and who owns it?"),
    box("A good installation day is uneventful. If it feels dramatic, the planning was missing."),
  ]),
  seo: {
    title: "What happens on installation day",
    description:
      "What a planned smart home installation looks like from the first visit to handover: the order of the work, who is in your home and what you are left with.",
    index: true,
  },
};

const ON_THE_WALL: Post = {
  title: "Why the best smart homes still have something on the wall",
  slug: "something-on-the-wall",
  author: AUTHOR,
  date: "2026-10-29",
  tags: ["Design", "Everyday use"],
  excerpt:
    "A phone is a poor light switch. The homes that are easy to live in keep a few plain controls where your hand already goes.",
  image: {
    src: "/blog/something-on-the-wall.jpg",
    width: 2560,
    height: 1440,
    alt: "A bronze-framed touch panel on a wall beside a doorway, showing the temperature and six controls",
  },
  body: body([
    p(
      "It is tempting to think a smart home lives in an app. The app matters, but it is the wrong first control for almost everything you do in a house. Nobody wants to unlock a phone to turn on a light.",
    ),
    h2("The phone is the wrong first control"),
    p(
      "A phone belongs to one person. A home is used by a family, by guests, by staff and by children, and half of them will never install the app. The phone is also somewhere else at the moment you need it: charging upstairs, in a bag, in the other hand.",
    ),
    p(
      "A control on the wall has none of those problems. It is where your hand already goes when you walk into a room, it works for whoever is standing there, and it needs no login.",
    ),
    h2("What belongs on the wall"),
    li("A keypad by the door of each main room, with a few buttons that say what they do."),
    li("One larger panel where the household gathers, for the things that need a screen."),
    li("A thermostat you can read from across the room."),
    li("The entry panel by the front door, for whoever is at the gate."),
    p(
      "The buttons should name what happens in the room, not the device behind it. “Evening” is a better label than “Dimmer 2”. One press sets the lights, the curtains and the temperature together, and the same press works every day.",
    ),
    h2("Fewer buttons, better labels"),
    p(
      "The usual mistake is to give every function its own button. A wall of twelve unlabelled switches is harder to use than the four it replaced. A good keypad has a handful of choices, in words, and an obvious way to turn everything off.",
    ),
    quote(
      "A system that needs an expert to operate has failed. Everyone in the house should be able to use it without being taught twice.",
    ),
    h2("The test: a guest on their first evening"),
    p(
      "Picture someone who has never been in your home. Can they turn on the bathroom light, close the curtains in their room and set the temperature without asking? If they can, the system is well designed. If they need the app, a tutorial or you, it is not finished.",
    ),
    p(
      "The app is still worth having. It is where you check the cameras from the office, let a delivery in and change how a scene behaves. It works best as the second way to do things, never the only one.",
    ),
  ]),
  seo: {
    title: "Why smart homes still need wall controls",
    description:
      "An app is the wrong first control for a home. What belongs on the wall, how few buttons it takes and the simple test of a guest on their first evening.",
    index: true,
  },
};

const WIFI: Post = {
  title: "Wi-Fi isn’t enough: the network your smart home really runs on",
  slug: "wifi-is-not-enough",
  author: AUTHOR,
  date: "2026-10-20",
  tags: ["Networking", "Planning"],
  excerpt:
    "Every camera, lock and speaker leans on the same network. If that network is one router in a cupboard, everything else inherits its limits.",
  image: {
    src: "/blog/wifi-is-not-enough.jpg",
    width: 2560,
    height: 1440,
    alt: "An open-plan living and dining room with a slatted walnut wall, sheer curtains and glass doors open to a garden",
  },
  body: body([
    p(
      "When a smart home misbehaves, the device usually gets the blame. The camera freezes, the speaker drops out, the doorbell answers late. Very often the device is fine and the network under it is not.",
    ),
    h2("One router was never meant for this"),
    p(
      "The router your internet provider supplies is built to get a few phones and laptops online. A connected home asks far more of it: cameras sending video all day, panels and speakers in every room, locks and sensors that must answer at once. One box in a cupboard near the front door cannot cover a villa on its own.",
    ),
    p(
      "Villa walls are usually concrete or block, and Wi-Fi does not pass through them well. The signal that is strong in the hall can be unusable two rooms away, and outdoors by the gate, where the camera and the intercom are, it is often weakest of all.",
    ),
    h2("What should be on a cable"),
    p(
      "The rule is simple. Anything that does not move should be wired if it can be. Cameras, the intercom, the television, wall panels and the equipment in the cabinet all work better on a cable, and many can take their power over the same one.",
    ),
    p(
      "Wi-Fi is then left for what really is wireless: phones, tablets and the few devices that cannot be reached by a cable. With less to carry, it does that job far better.",
    ),
    h2("Coverage is designed, not boosted"),
    p(
      "Plug-in boosters are the usual fix, and they mostly move the problem. Proper coverage comes from access points placed for the building, each wired back to the same network, so a phone moves between them without dropping.",
    ),
    box(
      "If your installer has not asked where your router is and how the house is cabled, they have not planned the network.",
    ),
    h2("Keeping devices apart"),
    p(
      "A well-set-up network also keeps things separate. Guests get internet access without seeing your cameras. The devices that run the house sit on their own part of the network, away from laptops and phones. If one thing is compromised, it cannot reach everything else.",
    ),
    h2("Questions worth asking"),
    li("Which devices will be wired, and which will rely on Wi-Fi?"),
    li("Where will the access points go, and how were those places chosen?"),
    li("Are guests and household devices kept apart?"),
    li("Who looks after the network once the installation is finished?"),
  ]),
  seo: {
    title: "Wi-Fi is not enough for a smart home",
    description:
      "Why one router cannot run a connected villa: what belongs on a cable, how coverage is planned and how to keep household devices apart from guests.",
    index: true,
  },
};

// Two more, drafted for Shivanshu's review (2026-12-13) on the topics Search
// Console shows people already reach the site for: "room control system
// dubai" and "uae", and "automatic garage doors in dubai" (docs/updates/
// 2.1.0.md, read 2026-12-12). Held to the same limits as the three above;
// the pairings they describe are the solution pages' confirmed Works with.
const ROOM_CONTROL: Post = {
  title: "Room control systems: how a villa works one room at a time",
  slug: "room-control-systems",
  author: AUTHOR,
  date: "2026-12-22",
  tags: ["Planning", "Everyday use"],
  excerpt:
    "A room control system puts a room’s lights, cooling, curtains and music behind one control by the door. Here is what it should do.",
  image: {
    src: "/blog/room-control-systems.jpg",
    width: 2000,
    height: 1125,
    alt: "A living room at dusk with warm light along the ceiling, a curtain half drawn and a four-button keypad by the door",
  },
  body: body([
    p(
      "In a good hotel, every room has its own controls by the bed and the door: the lights, the cooling, the curtains. Guests use them on their first night without being shown. A room control system brings the same idea into a villa. Each room gets one place where its lights, its air conditioning, its curtains and its music are set, and the room behaves the same way every day.",
    ),
    h2("What a room controller actually controls"),
    p(
      "A room controller is [the panel or keypad by the door](/solutions/wall-controller). Behind it sits whatever the room has: the lighting circuits, the AC unit or its zone, the curtain motors, the speakers in the ceiling. The controller does not replace any of them. It gives them one face, so settling into a room no longer means reaching for a switch, a remote and a phone.",
    ),
    p(
      "It should show only what is in that room. A guest bedroom panel with buttons for the garden lights and the pool pump is a panel nobody will trust.",
    ),
    h2("Scenes, named for what you are doing"),
    p(
      "The heart of room control is the scene: one press that sets several things at once. The useful ones are named for what is happening in the room, not for the equipment behind it. A bedroom might have Morning, Reading and Sleep. A living room might have Guests, Film and Off. A majlis might have Welcome and Evening.",
    ),
    p(
      "Each room needs only a few. If a room has more scenes than anyone can remember, the extra ones will never be pressed.",
    ),
    quote("A room should be ready after one press, not after five."),
    h2("No two rooms are set up the same"),
    p(
      "Rooms are not used the same way, so they should not behave the same way. A bedroom wants a dim light for the night and curtains that stay closed until you choose. A children’s room wants a few plain buttons within a child’s reach. A guest suite wants everything obvious, because the person using it has never seen it before. A kitchen wants bright light when it is busy and a low path of light late at night.",
    ),
    h2("The room and the house"),
    p(
      "Room control works best when the rooms also belong to one house. Goodnight, pressed by the bed, can lock the doors, turn off the lights and set the AC to sleep. Leaving home, pressed at the door, can lock the front door and close the gate. Each room keeps its own controls, and the house adds a few that reach everywhere, all in the same app.",
    ),
    p(
      "It should also keep working when the internet does not. The controls in a room talk to the equipment inside the house, so the lights and the cooling still answer when the connection drops. The internet is only needed to reach the house from somewhere else.",
    ),
    h2("Planning it room by room"),
    p(
      "A room control system is planned the way it is used: room by room. Which rooms are used most, who uses them, where each control should sit and what each room already has. In a home that is already lived in, much of it can often use the wiring that is there, and anything that cannot is decided before a wall is opened.",
    ),
    p(
      "Nor does it have to happen all at once. Many homes start with the rooms used every day, the living room and the main bedroom, and add the rest later on the same system.",
    ),
    h2("Questions to ask"),
    li("What will each room’s control show, and will it show anything from another room?"),
    li("Which scenes will each room have, and who decides what they do?"),
    li("What still works in a room when the internet is down?"),
    li("Can scenes and labels be changed later, and by whom?"),
    box(
      "Judge a room control system by the room, not the panel. Walk in, press one button, and the room should be ready.",
    ),
  ]),
  seo: {
    title: "Room control systems for villas in Dubai",
    description:
      "What a room control system does in a villa: one control per room for the lights, AC, curtains and music, scenes for each room, and what to ask first.",
    index: true,
  },
};

const GARAGE_AND_GATES: Post = {
  title: "Automatic garage doors and gates: what to check before you connect them",
  slug: "garage-doors-and-gates",
  author: AUTHOR,
  date: "2026-12-22",
  tags: ["Security", "Everyday use"],
  excerpt:
    "A gate you can open from your phone is useful. One that closes on a car, or stays open all afternoon, is not. What to check first.",
  image: {
    src: "/blog/garage-doors-and-gates.jpg",
    width: 2000,
    height: 1125,
    alt: "A villa driveway at dusk with the sliding gate open, lit bollards along both sides and the garage door closed at the end",
  },
  body: body([
    p(
      "Connecting a [garage door or a driveway gate](/solutions/garage) is one of the most useful things a smart home can do. You open it as you turn into the street, you let a delivery in while you are out, and you stop wondering whether you closed it. It is also the one thing in the house that moves something heavy on its own, so a few checks come first.",
    ),
    h2("Start with the door, not the app"),
    p(
      "Most motorised doors and gates can be connected. A door that is opened by hand needs a motor first, and some older motors cannot be connected at all. That is worth knowing before anything is bought, and [the visit](/visit) is the time to find out, when someone can look at the motor, the track and the wiring.",
    ),
    p(
      "Dubai is hard on moving parts. Heat, sand and dust wear tracks, rollers and seals, and a door that already sticks or strains will not improve because it now has an app. If it needs servicing, service it first.",
    ),
    h2("Safety before convenience"),
    p(
      "A door that can be closed from a phone can be closed by someone who cannot see it. It must stop and reverse when something is in the way: a car, a bicycle, a child. That is the job of the safety sensors across the opening, and they should be tested before the door is connected, not after.",
    ),
    p(
      "For the same reason, think before letting it close itself. The door can close on its own after a set time, or your phone can simply remind you that it is still open. Where people and cars move about the opening, the reminder is usually the better choice.",
    ),
    h2("When the power goes"),
    p(
      "Ask what happens in a power cut. A properly connected door can still be opened by hand, the way it can today, and the system picks up again when the power returns. Make sure everyone at home knows where the manual release is and how to use it.",
    ),
    h2("Who can open it, and when"),
    p(
      "The real change is in who can open the door. Family can have permanent access. A driver or a delivery can be let in once. Every opening is recorded, so you can see when the gate was used.",
    ),
    p(
      "With a camera at the gate, you see who is there before you open. A car stops, the gate camera opens on your phone, and you open the gate from the same screen, wherever you are.",
    ),
    h2("Part of the house, not a gadget"),
    p(
      "Connected to the rest of the house, the gate does more than open. After dark, the driveway and entrance lights can come on as it opens. Leaving home can close the gate and lock the front door in one tap. And arriving can start cooling the living areas before you are inside. One app runs all of it.",
    ),
    h2("Questions to ask"),
    li("Can my door or gate be connected as it is, or does it need a new motor?"),
    li("Do the safety sensors work, and who tests them?"),
    li("How do we open it in a power cut?"),
    li("Who can open it, and can I see when it was opened?"),
  ]),
  seo: {
    title: "Automatic garage doors and gates in Dubai",
    description:
      "What to check before connecting a garage door or gate: safety sensors, power cuts, who can open it, the camera at the gate and reminders when it is left open.",
    index: true,
  },
};

// Row 132 (SEO's report, 2026-12-19): the first of two articles a month on
// the queries that sell, drafted for Shivanshu's read. Its figures are the
// package deck's, as the pricing seed holds them; blog.test.ts compares the
// two, so a price change in the deck fails until the article follows it.
// The packages close it, and the introduction gives the range (Shivanshu,
// 2026-12-19).
const COST: Post = {
  title: "What home automation costs in Dubai",
  slug: "home-automation-cost-dubai",
  author: AUTHOR,
  date: "2026-12-22",
  tags: ["Planning"],
  excerpt:
    "Four packages, sized by the home, with installation included. What each costs, what the price covers and what moves the final figure.",
  image: {
    src: "/blog/home-automation-cost-dubai.jpg",
    width: 2560,
    height: 1440,
    alt: "A two-storey limestone villa in Dubai at dusk, every window lit, a carved bronze screen above and date palms either side",
  },
  body: body([
    p(
      "The first question most people ask about a smart home is what it costs, and the usual answer is that it depends. That is true, but it does not help anyone plan a budget. Smarthaus has four packages: the smallest, for a one-bedroom home, starts from AED 16,000, and the largest, for a four-bedroom home, from AED 68,000. Here is what the price covers, what moves it and, at the end, what each package costs.",
    ),
    h2("What the price covers"),
    p(
      "Every package covers the same parts of the house: lighting keypads, AC thermostats, motorised curtains, a smart door lock, a camera, and sensors that alert your phone to a leak or an open door. The larger packages add more of each, and colour lighting. The largest adds motion sensors, roller shutters and more cameras.",
    ),
    p(
      "In every package but the smallest, smoke sensors send an alert to your phone. They sit alongside the home’s fire alarm, not in place of it.",
    ),
    p(
      "The price includes the devices, their installation and configuration, and setting them up to work together in one app, tested before handover.",
    ),
    image({
      src: "/blog/home-automation-cost-dubai-living-room.jpg",
      width: 2560,
      height: 1440,
      alt: "A double-height living room in late sun, sheer linen curtains on a ceiling track and a small bronze keypad by the doorway",
    }),
    h2("What moves the final price"),
    p(
      "A package price is where the conversation starts, not where it ends. The final price follows a site visit and the scope agreed with you. What moves it:",
    ),
    li(
      "Curtains: their sizes and their tracks decide what the motors cost and how they are fitted.",
    ),
    li("Air conditioning: what can be controlled depends on the AC units already in the house."),
    li("Cameras: how many the home needs, the recorder, and how long footage is kept."),
    li(
      "Building work: civil works, electrical changes and authority approvals are quoted separately, before you commit.",
    ),
    p(
      "None of these is a surprise at the end. Each is looked at during the visit and written into the proposal.",
    ),
    h2("From the visit to a fixed price"),
    p(
      "[The site visit](/visit) comes with no obligation. We look at the rooms, the wiring, the AC units and the curtains, and ask how the house is used. The price that follows is fixed and itemised: every device and every line of work, with what each costs, so you can compare it line by line with any other quote.",
    ),
    image({
      src: "/blog/home-automation-cost-dubai-visit.jpg",
      width: 2560,
      height: 1440,
      alt: "Hands over a villa's floor plan on an oak table, one pointing to a room, beside a proposal, a pen and Arabic coffee",
    }),
    h2("Starting small"),
    p(
      "Not every home needs everything at once. Every package is built from the same devices on the same controller, so what goes in first stays when more is added. Many people start with the rooms they use every day and add the rest later.",
    ),
    h2("After the installation"),
    p(
      "Ongoing care is a separate annual plan, chosen after the installation rather than bundled into it, so a one-bedroom home is not paying for a villa’s cover.",
    ),
    h2("Questions to ask any installer"),
    li("Is the price for a whole package, with installation and configuration included?"),
    li("Which devices, and how many of each, does the price cover?"),
    li("What is quoted separately, and when will I know?"),
    li("Is the final price fixed and itemised before any work starts?"),
    h2("Four packages, sized by the home"),
    p(
      "Smarthaus prices its work as four packages, each sized by the home rather than by a list of gadgets. Each price is a starting point for the whole package, with installation and configuration included.",
    ),
    li("Starter, for one living room and one bedroom: from AED 16,000."),
    li("Aura, for one living room and two bedrooms: from AED 25,000."),
    li("Elevate, for one living room and three bedrooms: from AED 42,000."),
    li("Luxe, for one living room and four bedrooms: from AED 68,000."),
    p(
      "Every device in each package, and how many of each, is listed on [the packages page](/packages).",
    ),
    box(
      "A fair price for a smart home is one you can read line by line before anything is installed.",
    ),
  ]),
  seo: {
    title: "Home automation costs in Dubai, by package",
    description:
      "What home automation costs in Dubai: four packages from AED 16,000 for one bedroom to AED 68,000 for four, what each price covers and what changes it.",
    index: true,
  },
};

// Approved as written by Shivanshu on 2026-12-19, who confirmed its three
// claims the same day: what an older house can change (room in the conduits,
// the depth of the switch boxes, space in the electrical panel), a cable to
// each speaker set into a ceiling or a wall, and the order to do rooms in (the
// network, rooms about to be painted, everyday rooms, the rest).
const EXISTING_VILLA: Post = {
  title: "Fitting a smart home into a villa you already live in",
  slug: "smart-home-in-an-existing-villa",
  author: AUTHOR,
  date: "2026-12-22",
  tags: ["Planning", "Installation"],
  excerpt:
    "You do not need to be renovating. What can use the wiring that is there, what needs a new cable, and what the work is like to live with.",
  image: {
    src: "/blog/smart-home-in-an-existing-villa.jpg",
    width: 2560,
    height: 1440,
    alt: "A two-storey sand-coloured villa in morning light, linen seats on its deep terrace, with bougainvillea and date palms",
  },
  body: body([
    p(
      "Most advice about smart homes is written for a new build, or for a renovation with the walls already open. Most of the homes we work in are neither: people live in them, and the paint is finished. The trade calls that a retrofit, and three things decide how much work it is: what can use the wiring that is there, what needs a new cable, and how well a signal carries through the walls.",
    ),
    h2("What can use the wiring that is there"),
    p(
      "The parts of a house you touch every day are often the simplest to change, because the new control takes the place of an old one.",
    ),
    li("[Lighting](/solutions/lighting) is fitted to the wiring that is there wherever it can be."),
    li(
      "[Wall panels](/solutions/wall-controller) usually sit where a room’s old switches were, so nothing is added to the wall.",
    ),
    li(
      "[Air conditioning](/solutions/ac) usually keeps its units. The control is added to them, and many split and ducted systems can be connected.",
    ),
    li("[A smart lock](/solutions/smart-lock) fits most doors, and runs on batteries."),
    image({
      src: "/blog/smart-home-in-an-existing-villa-keypad.jpg",
      width: 2560,
      height: 1440,
      alt: "Two hands fitting a bronze keypad with four buttons by a walnut doorway, the old white switch on a dust sheet behind",
    }),
    h2("What usually needs a new cable"),
    p("Other parts depend on a cable, and in a finished house the question is how it gets there."),
    li(
      "[Cameras](/solutions/cameras) each have one cable back to the recorder, for power and picture.",
    ),
    li(
      "[Curtain motors](/solutions/curtains) need power near the top of the window. The curtains you have can often take one.",
    ),
    li(
      "[Speakers](/solutions/audio) set into a ceiling or a wall need a cable each. Ones that are already there can sometimes be connected.",
    ),
    li("Access points, which carry the Wi-Fi, are each wired back to the network."),
    p(
      "Each route is worked out at the site visit, before any price is given. Some routes need drilling, or a channel cut into the wall, and you are told where before the work begins.",
    ),
    h2("Why wireless is only part of the answer"),
    p(
      "A wireless device saves you a cable, but its signal still has to cross the house. Villa walls in Dubai are usually concrete or block, and Wi-Fi does not pass through them well, so a device that works in the hall may be out of reach two rooms away. In an existing villa, look at the network first, and keep wireless for the places a cable cannot reasonably reach. How that coverage is planned is in [our article on the network](/blog/wifi-is-not-enough).",
    ),
    h2("What an older house can change"),
    p(
      "Two villas built to the same plan can need different work. The difference is usually behind the walls:",
    ),
    li("Whether the conduits, the pipes the cables run in, have room for one more."),
    li(
      "How deep the boxes behind the switches are, and how much space is left in the electrical panel.",
    ),
    li(
      "The state of the AC units, the curtain tracks and the garage motor. Some older garage motors cannot be connected.",
    ),
    li("What an earlier installer left behind, and how well it was documented."),
    p(
      "A floor plan shows none of this, and neither does a phone call. At [the site visit](/visit), a technician and a technical lead go through the house with you, room by room. What is sound is kept, and anything that needs a new cable is named before you commit.",
    ),
    h2("Which rooms to do first"),
    p(
      "An existing home does not have to be finished in one go. If you are doing it in stages, this order keeps rework down:",
    ),
    li("The network, and a place for the equipment. Everything added later depends on both."),
    li("Any room about to be painted or redecorated, so its cables go in before the finish does."),
    li("The rooms you use every day, often the living room and the main bedroom."),
    li("The rest of the house, when it suits you."),
    p(
      "The first rooms stay as they are when the others join, because one app runs the whole house.",
    ),
    image({
      src: "/blog/smart-home-in-an-existing-villa-living-room.jpg",
      width: 2560,
      height: 1440,
      alt: "A living room with its lamp on and a book open, and through a walnut doorway a room with covered furniture and a stepladder",
    }),
    h2("Living in the house during the work"),
    p(
      "The work is done while you live there: in working hours, on a schedule agreed with you first, and a room at a time. Where a wall has been drilled or cut, it is made good afterwards. Anything bigger than that is in the proposal, before you have agreed to it.",
    ),
    p(
      "It helps to clear the walls and windows being worked on the evening before, and to mention any room you cannot do without, such as a nursery or a home office, when the schedule is agreed. How long an installation takes, and what happens at handover, is in [the answers to common questions](/faq).",
    ),
    h2("Questions to ask any installer"),
    li("What will use the wiring I have, and what needs a new cable?"),
    li("Where will each cable run, and who makes the walls good afterwards?"),
    li("Which of the things I already own can stay?"),
    li("What did you find at the visit that changes the plan?"),
    li("Which rooms will be out of use, and when?"),
    box("In a home you already live in, a good plan starts with what is behind the walls."),
  ]),
  seo: {
    title: "Smart home in an existing villa in Dubai",
    description:
      "Fitting a smart home into an existing villa in Dubai: what can use the wiring that is there, what needs a new cable, and which rooms to start with.",
    index: true,
  },
};

/**
 * Newest first, as the site lists them. The first four carry the day they go
 * live, 2026-12-22. The date is a day with no time, so two articles on one day
 * go by document id, A to Z (LIST_QUERY in src/sanity/fetch.ts): the id is
 * "post-" and the slug here, and in the Studio whatever Sanity made up. To put
 * one article ahead of another, give it a later day.
 */
export const POSTS: readonly Post[] = [
  GARAGE_AND_GATES,
  COST,
  ROOM_CONTROL,
  EXISTING_VILLA,
  INSTALLATION_DAY,
  FIVE_VENDORS,
  ON_THE_WALL,
  WIFI,
];
