import avatarUrl from '@/assets/avatar.png'
import type { Phase, ProjectDoc, Task, TaskStatus } from './types'

// Mock data transcribed from the Figma design 'TIME TRACKER WORKING' → 'Tabela zadataka'.
// EUR/h and price are not stored: they come from the role (see roles.ts).

const MONTHS: Record<string, string> = { Oct: '10', Nov: '11', Dec: '12' }

/** '27 Oct' → '2025-10-27' */
function day(value: string): string {
  const [d, m] = value.split(' ')
  return `2025-${MONTHS[m]}-${d.padStart(2, '0')}`
}

/** '01:30' → 90 */
function minutes(value: string | null): number | null {
  if (value === null) return null
  const [h, m] = value.split(':').map(Number)
  return h * 60 + m
}

type Row = [name: string, role: string, status: TaskStatus, estimate: string | null, date: string, deadline: string]

const D: TaskStatus = 'DONE'
const T: TaskStatus = 'TO DO'

const owner = { name: 'Snežana Gligorijević', avatarUrl }

interface SeedPhase {
  phase: Phase
  tasks: Task[]
}

function phase(number: string, name: string, rows: Row[]): SeedPhase {
  const tasks: Task[] = rows.map(([taskName, role, status, estimate, date, deadline], i) => ({
    id: `${number}-${String(i + 1).padStart(3, '0')}`,
    name: taskName,
    role,
    status,
    estimateMinutes: minutes(estimate),
    date: day(date),
    deadline: day(deadline),
  }))
  return { phase: { id: number, name, owner, taskIds: tasks.map((t) => t.id) }, tasks }
}

const seed: SeedPhase[] = [
  phase('01', 'Istraživanje i reference', [
    ['Analiza projektnog briefa', 'Account Director', D, '02:00', '27 Oct', '27 Oct'],
    ['Analiza projektnog briefa', 'Strategic Planner', D, '02:00', '27 Oct', '27 Oct'],
    ['Definisanje ciljeva i komunikacionih prioriteta', 'Strategic Planner', D, '04:00', '27 Oct', '27 Oct'],
    ['Analiza postojeće komunikacije brenda', 'Strategic Planner', D, '03:00', '28 Oct', '28 Oct'],
    ['Analiza postojeće komunikacije brenda', 'Art Director', D, '02:00', '28 Oct', '28 Oct'],
    ['Analiza konkurentskih proizvoda i ambalaže', 'Strategic Planner', D, '04:00', '29 Oct', '29 Oct'],
    ['Analiza konkurentskih proizvoda i ambalaže', 'Senior Designer', D, '03:00', '29 Oct', '29 Oct'],
    ['Prikupljanje vizuelnih referenci', 'Art Director', D, '03:00', '28 Oct', '28 Oct'],
    ['Prikupljanje vizuelnih referenci', 'Graphic Designer', D, '04:00', '28 Oct', '28 Oct'],
    ['Istraživanje trendova u kategoriji', 'Strategic Planner', D, '03:00', '29 Oct', '29 Oct'],
    ['Istraživanje trendova u kategoriji', 'Senior Designer', D, '03:00', '29 Oct', '29 Oct'],
    ['Analiza ciljne grupe i potrošačkih navika', 'Strategic Planner', D, '04:00', '30 Oct', '30 Oct'],
    ['Prikupljanje postojećih brand guidelines dokumenata', 'Account Executive', D, '00:30', '27 Oct', '27 Oct'],
    ['Prikupljanje tehničkih specifikacija ambalaže', 'Account Trainee', D, '00:45', '27 Oct', '27 Oct'],
    ['Prikupljanje tehničkih specifikacija ambalaže', 'Dobavljač', D, null, '27 Oct', '30 Oct'],
    ['Prikupljanje informacija o materijalima i tehnologiji štampe', 'DTP', D, '01:30', '27 Oct', '27 Oct'],
    ['Prikupljanje informacija o materijalima i tehnologiji štampe', 'Dobavljač', D, null, '27 Oct', '30 Oct'],
    ['Prikupljanje tekstualnih i zakonski obaveznih informacija', 'Account Executive', D, '01:00', '27 Oct', '27 Oct'],
    ['Prikupljanje tekstualnih i zakonski obaveznih informacija', 'Klijent', D, null, '27 Oct', '29 Oct'],
  ]),
  phase('02', 'Idejno rešenje', [
    ['Definisanje kreativnog koncepta', 'Strategic Planner', D, '06:00', '31 Oct', '31 Oct'],
    ['Definisanje kreativnog koncepta', 'Art Director', D, '05:00', '31 Oct', '31 Oct'],
    ['Razvoj kreativnih pravaca', 'Art Director', D, '10:00', '3 Nov', '4 Nov'],
    ['Razvoj vizuelnog identiteta ambalaže', 'Art Director', D, '08:00', '5 Nov', '6 Nov'],
    ['Razvoj vizuelnog identiteta ambalaže', 'Graphic Designer', D, '12:00', '5 Nov', '6 Nov'],
    ['Definisanje kolorita i tipografije', 'Art Director', D, '04:00', '7 Nov', '7 Nov'],
    ['Definisanje kolorita i tipografije', 'Senior Designer', D, '06:00', '7 Nov', '7 Nov'],
    ['Razvoj grafičkih elemenata i ilustracija', 'Senior Designer', D, '08:00', '7 Nov', '10 Nov'],
    ['Razvoj grafičkih elemenata i ilustracija', 'Graphic Designer', D, '12:00', '7 Nov', '10 Nov'],
    ['Razvoj komunikacionih poruka', 'Copywriter', D, '06:00', '3 Nov', '3 Nov'],
    ['Pisanje naziva, slogana i claimova', 'Copywriter', D, '06:00', '4 Nov', '4 Nov'],
    ['Definisanje hijerarhije informacija na ambalaži', 'Art Director', D, '02:00', '10 Nov', '10 Nov'],
    ['Definisanje hijerarhije informacija na ambalaži', 'Copywriter', D, '01:30', '10 Nov', '10 Nov'],
    ['Izrada prezentacije kreativnog koncepta', 'Art Director', D, '04:00', '12 Nov', '12 Nov'],
    ['Izrada prezentacije kreativnog koncepta', 'Graphic Designer', D, '06:00', '12 Nov', '12 Nov'],
    ['Interna prezentacija i evaluacija koncepta', 'Creative Director', D, '02:00', '13 Nov', '13 Nov'],
    ['Interna prezentacija i evaluacija koncepta', 'Art Director', D, '02:00', '13 Nov', '13 Nov'],
    ['PREZENTACIJA dizajna klijentu / sastanak', 'Account Manager', D, '02:00', '14 Nov', '14 Nov'],
    ['PREZENTACIJA dizajna klijentu / sastanak', 'Art Director', D, '02:00', '14 Nov', '14 Nov'],
    ['Obrada komentara i korekcije koncepta', 'Art Director', D, '02:00', '17 Nov', '17 Nov'],
    ['Obrada komentara i korekcije koncepta', 'Copywriter', D, '01:30', '17 Nov', '17 Nov'],
    ['Obrada komentara i korekcije koncepta', 'Graphic Designer', D, '04:00', '17 Nov', '17 Nov'],
    ['Finalizacija i odobrenje kreativnog pravca', 'Art Director', D, '01:00', '17 Nov', '17 Nov'],
    ['Finalizacija i odobrenje kreativnog pravca', 'Klijent', D, null, '17 Nov', '19 Nov'],
  ]),
  phase('03', 'Primena dizajna na noseći SKU', [
    ['Preuzimanje tehničkog dieline-a / konstrukcije ambalaže', 'DTP', D, '00:45', '13 Nov', '13 Nov'],
    ['Preuzimanje tehničkog dieline-a / konstrukcije ambalaže', 'Dobavljač', D, null, '13 Nov', '18 Nov'],
    ['Priprema radnog dokumenta u odgovarajućem formatu', 'Graphic Designer', D, '01:30', '18 Nov', '18 Nov'],
    ['Razrada dizajna na svim površinama ambalaže', 'Graphic Designer', D, '16:00', '20 Nov', '21 Nov'],
    ['Prilagođavanje grafike konstrukciji ambalaže', 'Graphic Designer', D, '06:00', '26 Nov', '26 Nov'],
    ['Unos i formatiranje produktnih informacija', 'Graphic Designer', D, '03:00', '27 Nov', '27 Nov'],
    ['Unos i formatiranje produktnih informacija', 'Copywriter', D, '02:00', '27 Nov', '27 Nov'],
    ['Integracija zakonski obaveznih informacija', 'Graphic Designer', D, '02:00', '27 Nov', '27 Nov'],
    ['Integracija zakonski obaveznih informacija', 'Account Manager', D, '01:00', '27 Nov', '27 Nov'],
    ['Integracija barkoda i deklaracije', 'Graphic Designer', D, '01:30', '27 Nov', '27 Nov'],
    ['Integracija barkoda i deklaracije', 'Account Executive', D, '00:30', '27 Nov', '27 Nov'],
    ['Razrada ilustracija i dodatnih grafičkih elemenata', 'Senior Designer', D, '06:00', '20 Nov', '20 Nov'],
    ['Razrada ilustracija i dodatnih grafičkih elemenata', 'Graphic Designer', D, '10:00', '24 Nov', '25 Nov'],
    ['Izrada 3D vizualizacije ambalaže', 'Graphic Designer', D, '02:00', '26 Nov', '26 Nov'],
    ['Izrada 3D vizualizacije ambalaže', '3D dizajner', T, null, '26 Nov', '1 Dec'],
    ['Provera vizuelne hijerarhije i čitljivosti', 'Art Director', T, '01:30', '28 Nov', '28 Nov'],
    ['Interna kontrola dizajna', 'Creative Director', T, '01:30', '28 Nov', '28 Nov'],
    ['Interna kontrola dizajna', 'Art Director', T, '02:00', '28 Nov', '28 Nov'],
    ['PREZENTACIJA dizajna klijentu / sastanak', 'Account Manager', T, '02:00', '2 Dec', '2 Dec'],
    ['PREZENTACIJA dizajna klijentu / sastanak', 'Art Director', T, '02:00', '2 Dec', '2 Dec'],
    ['Korekcije dizajna prema komentarima', 'Graphic Designer', T, '06:00', '3 Dec', '3 Dec'],
    ['Korekcije dizajna prema komentarima', 'Art Director', T, '01:30', '3 Dec', '3 Dec'],
    ['Finalno odobrenje dizajna nosećeg SKU-a', 'Art Director', T, '00:30', '4 Dec', '4 Dec'],
    ['Finalno odobrenje dizajna nosećeg SKU-a', 'Klijent', T, null, '4 Dec', '8 Dec'],
  ]),
  phase('04', 'Adaptacije na formate i gramaže', [
    ['Izrada liste svih SKU-ova i formata', 'Account Trainee', D, '01:00', '26 Nov', '26 Nov'],
    ['Prikupljanje specifikacija za svaki SKU', 'Account Executive', D, '01:30', '26 Nov', '26 Nov'],
    ['Prikupljanje specifikacija za svaki SKU', 'Dobavljač', T, null, '26 Nov', '28 Nov'],
    ['Priprema tehničkih podloga za adaptacije', 'DTP', T, '04:00', '1 Dec', '1 Dec'],
    ['Definisanje sistema vizuelnog razlikovanja SKU-ova', 'Art Director', T, '03:00', '1 Dec', '1 Dec'],
    ['Adaptacija dizajna na različite dimenzije ambalaže', 'Graphic Designer', T, '16:00', '5 Dec', '8 Dec'],
    ['Promena kolorita i grafičkih elemenata po varijantama', 'Senior Designer', T, '08:00', '5 Dec', '5 Dec'],
    ['Zamena naziva, fotografija i produktnih informacija', 'Senior Designer', T, '06:00', '8 Dec', '8 Dec'],
    ['Zamena naziva, fotografija i produktnih informacija', 'Copywriter', T, '02:00', '8 Dec', '8 Dec'],
    ['Prilagođavanje deklaracija i nutritivnih tabela', 'Senior Designer', T, '05:00', '9 Dec', '9 Dec'],
    ['Prilagođavanje deklaracija i nutritivnih tabela', 'Account Executive', T, '01:30', '9 Dec', '9 Dec'],
    ['Prilagođavanje barkodova i deklaracija', 'DTP', T, '03:00', '9 Dec', '9 Dec'],
    ['Izrada 3D vizualizacija svih SKU-ova', '3D dizajner', T, null, '9 Dec', '11 Dec'],
    ['Provera konzistentnosti dizajna kroz celu liniju', 'Art Director', T, '02:00', '10 Dec', '10 Dec'],
    ['Prezentacija adaptacija klijentu', 'Account Director', T, '02:00', '12 Dec', '12 Dec'],
    ['Prezentacija adaptacija klijentu', 'Art Director', T, '02:00', '12 Dec', '12 Dec'],
    ['Korekcije i finalno odobrenje svih SKU-ova', 'Graphic Designer', T, '06:00', '15 Dec', '15 Dec'],
    ['Korekcije i finalno odobrenje svih SKU-ova', 'Art Director', T, '01:30', '15 Dec', '15 Dec'],
    ['Korekcije i finalno odobrenje svih SKU-ova', 'Klijent', T, null, '15 Dec', '17 Dec'],
  ]),
  phase('05', 'Priprema za štampu', [
    ['Preuzimanje finalnih dizajn fajlova', 'DTP', T, '00:30', '16 Dec', '16 Dec'],
    ['Provera tehničkih specifikacija štampe', 'Account Manager', T, '00:45', '8 Dec', '8 Dec'],
    ['Provera tehničkih specifikacija štampe', 'DTP', T, '01:00', '8 Dec', '8 Dec'],
    ['Provera tehničkih specifikacija štampe', 'Dobavljač', T, null, '8 Dec', '10 Dec'],
    ['Provera dimenzija i konstrukcije ambalaže', 'DTP', T, '02:00', '16 Dec', '16 Dec'],
    ['Provera kolornih separacija', 'DTP', T, '02:00', '16 Dec', '16 Dec'],
    ['Priprema spot boja i Pantone definicija', 'DTP', T, '01:30', '16 Dec', '16 Dec'],
    ['Provera rezolucije fotografija i ilustracija', 'DTP', T, '01:30', '17 Dec', '17 Dec'],
    ['Unos deklaracije, generisanje barkodova', 'DTP', T, '03:00', '17 Dec', '17 Dec'],
    ['Izrada finalnih PDF fajlova za štampu', 'DTP', T, '04:00', '18 Dec', '18 Dec'],
    // The design shows "20:00" here, but the price (50,72 = 2 × 25,36) and the phase total (20:00) both imply 02:00.
    ['Preflight kontrola fajlova', 'DTP', T, '02:00', '18 Dec', '18 Dec'],
    ['Interna tehnička kontrola', 'Account Manager', T, '01:00', '19 Dec', '19 Dec'],
    ['Slanje fajlova dobavljaču na proveru', 'DTP', T, '00:30', '19 Dec', '19 Dec'],
    ['Slanje fajlova dobavljaču na proveru', 'Account Executive', T, '00:15', '19 Dec', '19 Dec'],
  ]),
  phase('06', 'Produkcija probnog otiska', [
    ['Slanje fajlova dobavljaču', 'DTP', T, '00:30', '22 Dec', '22 Dec'],
    ['Definisanje specifikacije probnog otiska', 'DTP', T, '01:00', '22 Dec', '22 Dec'],
    ['Definisanje specifikacije probnog otiska', 'Dobavljač', T, null, '22 Dec', '23 Dec'],
    ['Izrada probnog otiska', 'Dobavljač', T, null, '24 Dec', '26 Dec'],
    ['Dostavljanje probnog otiska agenciji', 'Kurir / spoljni trošak', T, null, '29 Dec', '29 Dec'],
    ['Provera dizajna i tekstova', 'DTP', T, '02:00', '30 Dec', '30 Dec'],
    ['Provera dizajna i tekstova', 'Art Director', T, '01:30', '30 Dec', '30 Dec'],
    ['Evidentiranje uočenih odstupanja', 'DTP', T, '01:00', '30 Dec', '30 Dec'],
    ['Evidentiranje uočenih odstupanja', 'Art Director', T, '00:45', '30 Dec', '30 Dec'],
    ['Definisanje potrebnih korekcija', 'Art Director', T, '01:00', '30 Dec', '30 Dec'],
    ['Definisanje potrebnih korekcija', 'DTP', T, '01:00', '30 Dec', '30 Dec'],
    ['Izrada novog probnog otiska po potrebi', 'Dobavljač / spoljni trošak', T, null, '30 Dec', '31 Dec'],
    ['Finalno odobrenje probnog otiska', 'Art Director', T, '00:30', '31 Dec', '31 Dec'],
    ['Finalno odobrenje probnog otiska', 'Klijent', T, null, '31 Dec', '31 Dec'],
  ]),
  phase('07', 'Produkcija makete', [
    ['Definisanje specifikacije makete', 'Art Director', T, '01:00', '22 Dec', '22 Dec'],
    ['Definisanje specifikacije makete', 'Account Manager', T, '00:30', '22 Dec', '22 Dec'],
    ['Priprema fajlova za izradu makete', 'DTP', T, '02:00', '22 Dec', '22 Dec'],
    ['Izrada makete', 'Dobavljač', T, null, '23 Dec', '26 Dec'],
    ['Kontrola kvaliteta izrade i završne obrade', 'Art Director', T, '01:00', '29 Dec', '29 Dec'],
    ['Kontrola kvaliteta izrade i završne obrade', 'Account Manager', T, '00:45', '29 Dec', '29 Dec'],
    ['Kontrola kvaliteta izrade i završne obrade', 'DTP', T, '01:00', '29 Dec', '29 Dec'],
    ['Korekcije makete po potrebi', 'Dobavljač', T, null, '30 Dec', '31 Dec'],
    ['Korekcije makete po potrebi', 'DTP', T, '01:00', '30 Dec', '30 Dec'],
    ['Finalno odobrenje makete', 'Art Director', T, '00:30', '31 Dec', '31 Dec'],
    ['Finalno odobrenje makete', 'Account Manager', T, '00:30', '31 Dec', '31 Dec'],
    ['Finalno odobrenje makete', 'DTP', T, '00:30', '31 Dec', '31 Dec'],
  ]),
  phase('08', 'Isporuka open files', [
    ['Prikupljanje svih finalnih radnih fajlova', 'Senior Designer', T, '01:00', '24 Dec', '24 Dec'],
    ['Prikupljanje svih finalnih radnih fajlova', 'DTP', T, '01:30', '24 Dec', '24 Dec'],
    ['Priprema i pakovanje Illustrator fajlova', 'DTP', T, '02:00', '24 Dec', '24 Dec'],
    ['Prikupljanje korišćenih fotografija i ilustracija', 'Senior Designer', T, '01:00', '25 Dec', '25 Dec'],
    ['Priprema finalnih PDF fajlova', 'DTP', T, '01:30', '25 Dec', '25 Dec'],
    ['Finalna kontrola kompletnosti dokumentacije', 'DTP', T, '01:00', '26 Dec', '26 Dec'],
    ['Finalna kontrola kompletnosti dokumentacije', 'Art Director', T, '00:30', '26 Dec', '26 Dec'],
    ['Arhiviranje projekta u agencijskom sistemu', 'DTP', T, '01:00', '31 Dec', '31 Dec'],
    ['Arhiviranje projekta u agencijskom sistemu', 'Account Manager', T, '00:15', '31 Dec', '31 Dec'],
    ['Slanje i predaja fajlova klijentu', 'Account Executive', T, '00:15', '31 Dec', '31 Dec'],
  ]),
]

export const initialDoc: ProjectDoc = {
  phaseOrder: seed.map((s) => s.phase.id),
  phases: Object.fromEntries(seed.map((s) => [s.phase.id, s.phase])),
  tasks: Object.fromEntries(seed.flatMap((s) => s.tasks.map((t) => [t.id, t]))),
}
