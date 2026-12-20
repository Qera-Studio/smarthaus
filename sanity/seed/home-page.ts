// Seed for the homePage document, from the content files and components it
// replaced on 2026-11-11 (src/content/hero-carousel.ts, partners.ts,
// hardware.ts, stats.ts, process.ts, and the copy in HomeHero, Hardware,
// Stats, Process, Care, Pricing and HomeEnquiry).
//
// Claims, as confirmed (AGENTS.md, claims audit): the rating and "182+ Dubai
// projects" (Shivanshu, 2026-10-28 and 2026-11-04; 182 from Sunil's records,
// 2026-12-12); the four figures are Smarthaus's own record (2026-10-07);
// Premium Care's six-hour window (2026-09-28). The hero, hardware and
// process pictures are the client's approved AI images (2026-12-13).
import type { HomePage } from "../../src/sanity/types";

export const HOME_PAGE: HomePage = {
  seo: {
    title: "Smarthaus | Home Automation and Security in Dubai",
    absolute: true,
    description:
      "Cameras, entry, audio and home automation for Dubai villas, installed, connected and looked after by one licensed team. Book a site visit.",
    index: true,
  },
  hero: {
    title: "Smart home at your fingertips",
    lede: "Cameras, entry, audio and home automation for Dubai villas. Installed, connected and looked after by one licensed team. The site visit is free.",
    visitCta: "Book a site visit",
    whatsappCta: "WhatsApp",
    whatsappMessage: "Hi, I'm interested in home automation for my villa.",
    proof: [
      "4.8 on Google reviews",
      "182+ Dubai projects",
      "SIRA Licence",
      "by Maple Technologies",
    ],
    stripLabel: "What we install",
    cards: [
      {
        id: "lighting",
        title: "Lighting",
        line: "Light that follows your evening, from warm at dusk to off when you leave.",
        cta: "View lighting",
        href: "/solutions/lighting",
        image: {
          src: "/hero/hero_carousel/lighting_hero.jpg",
          width: 1817,
          height: 2272,
          alt: "A dining room lit by a cove in the ceiling, a crystal chandelier and warm downlights",
        },
      },
      {
        id: "curtains",
        title: "Curtains",
        line: "Curtains that close before the afternoon heat and open with your alarm.",
        cta: "View curtains",
        href: "/solutions/curtains",
        image: {
          src: "/hero/hero_carousel/curtains_hero.jpg",
          width: 1817,
          height: 2272,
          alt: "Sheer curtains drawn across a double-height window in a bright living room",
        },
      },
      {
        id: "cameras",
        title: "Cameras",
        line: "Cameras on the boundary that only call you when it matters.",
        cta: "View cameras",
        href: "/solutions/cameras",
        image: {
          src: "/hero/hero_carousel/cctv_hero.jpg",
          width: 1817,
          height: 2272,
          alt: "A small camera on the wall above a wooden front door",
        },
      },
      {
        id: "wall-controller",
        title: "Wall controller",
        line: "One panel by the door for the lights, the climate and the music.",
        cta: "View controllers",
        href: "/solutions/wall-controller",
        image: {
          src: "/hero/hero_carousel/controller_hero.jpg",
          width: 1817,
          height: 2272,
          alt: "A touch panel on a wall beside a kitchen with an island and bar stools",
        },
      },
      {
        id: "smart-lock",
        title: "Smart lock",
        line: "No keys to lose. A code for everyone, and one for guests that expires.",
        cta: "View smart locks",
        href: "/solutions/smart-lock",
        image: {
          src: "/hero/hero_carousel/smartLock_hero.jpg",
          width: 1817,
          height: 2272,
          alt: "A keypad lock set into a walnut front door",
        },
      },
      {
        id: "garage-door",
        title: "Garage door",
        line: "The garage opens as you turn into the drive and closes behind you.",
        cta: "View garage doors",
        href: "/solutions/garage",
        image: {
          src: "/hero/hero_carousel/garageDoor_hero.jpg",
          width: 2560,
          height: 1440,
          alt: "A dark garage door under a lit canopy at dusk, lines of light set into the driveway",
        },
      },
      {
        id: "air-conditioning",
        title: "Air conditioning",
        line: "Every room on its own schedule, cool before you get home.",
        cta: "View air conditioning",
        href: "/solutions/ac",
        image: {
          src: "/hero/hero_carousel/ac_hero.jpg",
          width: 1817,
          height: 2272,
          alt: "A split air conditioner high on a living room wall, above a television",
        },
      },
      {
        id: "audio",
        title: "TV and audio",
        line: "Music that follows you from the kitchen to the terrace.",
        cta: "View audio",
        href: "/solutions/audio",
        image: {
          src: "/hero/hero_carousel/audio_hero.jpg",
          width: 1817,
          height: 2272,
          alt: "A television on a marble wall between two floor-standing speakers",
        },
      },
    ],
  },
  hardware: {
    heading: "One stop, full house",
    lead: "Cameras, locks, lighting, climate and sound on one system. The team that installs it is the team you call when something needs attention.",
    items: [
      {
        id: "smart-lock",
        title: "Smart lock",
        description:
          "No keys to cut or lose. Everyone in the house has their own code, and staff or guests get one that works on the days you choose and stops working after. The lock keeps a record of who came in and when, and locks itself from your phone if you left in a hurry.",
        cta: "View smart locks",
        href: "/solutions/smart-lock",
        icon: "smartLock.svg",
        image: {
          src: "/hero/hardware/smartLock.jpg",
          width: 1817,
          height: 2272,
          alt: "A keypad lock on a walnut front door, seen from the hall inside",
        },
      },
      {
        id: "wall-controller",
        title: "Wall controller",
        description:
          "One panel in each room replaces the bank of switches by the door. Lighting scenes, climate, curtains and audio sit on a single screen at eye level, so the house works for a guest or a child with no phone and no app.",
        cta: "View controllers",
        href: "/solutions/wall-controller",
        icon: "smartScreen.svg",
        image: {
          src: "/hero/hardware/wallController.jpg",
          width: 1817,
          height: 2272,
          alt: "A wall panel showing the room's temperature beside a softly lit living room",
        },
      },
      {
        id: "lighting",
        title: "Lighting",
        description:
          "Scenes instead of switches. The lights warm as the evening comes in, dim for a film, and go off when the last person leaves a room. One press by the bed turns off the whole house, and one at the front door welcomes you home after dark.",
        cta: "View lighting",
        href: "/solutions/lighting",
        icon: "lighting.svg",
        image: {
          src: "/hero/hardware/lighting.jpg",
          width: 1817,
          height: 2272,
          alt: "A stone staircase lit by small lights set into the wall beside each step",
        },
      },
      {
        id: "garage-door",
        title: "Garage door",
        description:
          "The door opens as your car turns into the drive and closes behind you without a remote to find. If it is still open twenty minutes later, your phone tells you, and you can close it from wherever you are.",
        cta: "View garage doors",
        href: "/solutions/garage",
        icon: "garageDoor.svg",
        image: {
          src: "/hero/hardware/garageDoor.jpg",
          width: 1817,
          height: 2272,
          alt: "A villa's garage door half open and lit from inside at dusk",
        },
      },
      {
        id: "curtains",
        title: "Curtains",
        description:
          "Motorised tracks follow the sun. Curtains close before the afternoon heat reaches the glass and open with your morning alarm, quietly enough that they do not wake anyone. Every track is on the same panel and the same schedule as the lights.",
        cta: "View curtains",
        href: "/solutions/curtains",
        icon: "curtains.svg",
        image: {
          src: "/hero/hardware/curtains.jpg",
          width: 1817,
          height: 2272,
          alt: "A roller blind half lowered over a study's floor-to-ceiling window",
        },
      },
      {
        id: "air-conditioning",
        title: "Air conditioning",
        description:
          "Each room runs on its own schedule instead of one thermostat for the whole floor. The house cools before you arrive rather than all day, pauses when a window is opened, and stops chilling empty rooms to eighteen degrees while nobody is home.",
        cta: "View air conditioning",
        href: "/solutions/ac",
        icon: "ac.svg",
        image: {
          src: "/hero/hardware/ac.jpg",
          width: 1817,
          height: 2272,
          alt: "A bronze thermostat beside a window, its screen showing the temperature",
        },
      },
      {
        id: "tv",
        title: "TV and audio",
        description:
          "One remote for the television, the sound and the room. Music follows you from the kitchen to the terrace, and a single press for a film dims the lights and closes the curtains before the first scene.",
        cta: "View audio",
        href: "/solutions/audio",
        icon: "tv.svg",
        image: {
          src: "/hero/hardware/tv.jpg",
          width: 1817,
          height: 2272,
          alt: "A living room with a television on a marble wall and speakers set into the ceiling",
        },
      },
      {
        id: "cameras",
        title: "Cameras",
        description:
          "The cameras watch the boundary, not just the doorway. They tell people and vehicles apart from moving branches and cats, so your phone only buzzes when it matters. When you are away, the same cameras are what let you check the house in three seconds instead of calling someone.",
        cta: "View cameras",
        href: "/solutions/cameras",
        icon: "cctv.svg",
        image: {
          src: "/hero/hardware/cctv.jpg",
          width: 1817,
          height: 2272,
          alt: "A camera on the corner of a villa, watching a driveway and a parked car",
        },
      },
    ],
  },
  stats: {
    heading: "The work so far",
    // Drafted 2026-12-12 and approved by Shivanshu the same day, from facts
    // on the site: operating since 2019, one licensed team. Lengthened
    // 2026-12-14 (Shivanshu, draft B), from About's confirmed promises: the
    // visit, the fixed and itemised price, homes already lived in, and one
    // team that designs, installs and maintains.
    statement:
      "Since 2019, one licensed team has designed, installed and looked after every system we put in. Each job starts with a visit to the home and a fixed, itemised price, and most are in homes already lived in. The people who fit a system are the ones you call when it needs care. These are the numbers it adds up to.",
    items: [
      {
        value: "150+",
        label: "Households we've worked for",
      },
      {
        value: "200+",
        label: "Homes we've fitted",
      },
      {
        value: "350+",
        label: "Systems installed",
      },
      {
        value: "90%",
        label: "Care plans renewed for another year",
      },
    ],
  },
  // Drafted for Shivanshu's review (2026-11-16). The six standards under it
  // are confirmed as installed in clients' homes the same day.
  connectivity: {
    heading: "One system, whatever your devices speak",
    lead: "Your lights, locks, cameras and climate rarely share a maker. We install equipment on each of these standards and connect it, so all of it answers to one system.",
  },
  // Visit, install, maintain, above the hardware (Shivanshu, 2026-12-20). On
  // the solution pages from 2026-11-16, drafted from the About page's
  // confirmed promises and approved as written (2026-11-19).
  processCards: {
    heading: "One team, start to finish",
    subtext:
      "We visit, install and look after the whole system ourselves, so you have one team and one number to call.",
    steps: [
      {
        title: "Site visit",
        text: "A technician and a technical lead spend about 90 minutes in your home. The price that follows is fixed and itemised.",
      },
      {
        title: "Installation",
        text: "The same team installs it, then hands over a record of what went in, where it sits and how it is set up.",
      },
      {
        title: "Maintenance",
        text: "Maintenance, updates and one number to call, for as long as you want us.",
      },
    ],
  },
  process: {
    heading: "How a job runs",
    stepLabel: "Step",
    pages: [
      {
        id: "cycle",
        title: "From the first visit to the years after it",
        body: [
          "It takes five steps. A technician assesses the house, you get a fixed itemised price within 48 hours, and the installation happens while you carry on living there.",
          "At handover we set the system up with you and train everyone who will use it, then leave a full record of what went in and where. After that you have one number to call.",
          "You see the price before the work starts and the documentation before we leave. Nothing in this process arrives as a surprise.",
        ],
        duration: "3 days",
        layout: "intro",
        images: [],
      },
      {
        id: "site-assessment",
        step: "01",
        title: "Site visit",
        body: [
          "A technician visits, checks your cabling, network and existing systems, and listens to how you use the house.",
        ],
        duration: "90 minutes",
        layout: "portraitLead",
        images: [
          {
            src: "/hero/process/1.1.jpg",
            width: 1817,
            height: 2272,
            alt: "A technician checking a door frame with a meter while a colleague takes notes on a tablet",
          },
          {
            src: "/hero/process/1.2.jpg",
            width: 1817,
            height: 2272,
            alt: "A technician at a villa's gate with a plan on a tablet, showing the owner where things will go",
          },
        ],
      },
      {
        id: "proposal",
        step: "02",
        title: "Proposal",
        body: [
          "A fixed, itemised price within 48 hours. Every device, every hour of work, written down.",
        ],
        duration: "48 hours",
        layout: "wideRight",
        images: [
          {
            src: "/hero/process/2.1.jpg",
            width: 2048,
            height: 2048,
            alt: "A hand drawing a room's plan on a tablet with a stylus",
          },
        ],
      },
      {
        id: "installation",
        step: "03",
        title: "Installation",
        body: [
          "Two to three days for a smaller system, four to five for a full villa. You stay in the house throughout.",
        ],
        duration: "2 to 5 days",
        layout: "bannerSplit",
        images: [
          {
            src: "/hero/process/3.1.jpg",
            width: 1817,
            height: 2272,
            alt: "An installer fitting a bronze switch plate into a wall",
          },
          {
            src: "/hero/process/3.2.jpg",
            width: 1817,
            height: 2272,
            alt: "An installer in a hard hat fitting a speaker into a ceiling",
          },
        ],
      },
      {
        id: "handover",
        step: "04",
        title: "Handover",
        body: [
          "We set it up with you, train everyone who'll use it, and leave a full record of what was installed and where.",
        ],
        duration: "1 day",
        layout: "stacked",
        images: [
          {
            src: "/hero/process/4.1.jpg",
            width: 2560,
            height: 1440,
            alt: "A technician going over a floor plan with the owner at a table",
          },
        ],
      },
      {
        id: "care",
        step: "05",
        title: "Care",
        body: ["Maintenance, updates and one number to call, for as long as you want us."],
        duration: "365 days",
        layout: "offsetPair",
        images: [
          {
            src: "/hero/process/5.1.jpg",
            width: 1817,
            height: 2272,
            alt: "A technician cleaning a camera under a villa's eaves",
          },
          {
            src: "/hero/process/5.2.jpg",
            width: 1817,
            height: 2272,
            alt: "A technician testing a distribution board with a meter",
          },
        ],
      },
    ],
  },
  care: {
    heading: "Looked after, long after installation",
    lead: "With Smarthaus Premium Care you call one number, day or night, and someone who knows your installation picks up.",
    packagesHeading: "Annual maintenance packages",
    packages: [
      {
        name: "Standard Care",
        description:
          "Two planned visits a year, remote monitoring between them, and software kept current. When something needs attention, we respond the next business day.",
        tone: "light",
      },
      {
        name: "Premium Care",
        description:
          "Everything in Standard Care, plus priority response within 6 hours, seven days a week, including evenings and weekends. One number, a named engineer who knows your installation, and no triage queue.",
        tone: "dark",
      },
    ],
  },
  // From the package deck (2026-11-19): its heading, its four homes.
  pricing: {
    heading: "Designed around your home",
    standfirst:
      "Four packages, from one bedroom to four, each a clear starting point. The final price is fixed after a site visit.",
    compareCta: "Compare the packages",
  },
  enquiry: {
    title: "Book a site visit",
    standfirst: "Tell us a little about your home and we’ll call you back during business hours.",
  },
  articlesHeading: "Articles",
};
