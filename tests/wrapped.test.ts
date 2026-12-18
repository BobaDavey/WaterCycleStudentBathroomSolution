import { after, before, describe, it, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createDatabase, type Database } from '../src/lib/db';
import { AppError, hashPassword, userFrom } from '../src/lib/auth';
import { WaterCycle } from '../src/lib/domain';
import type { StudentWrapped, TeacherWrapped, User } from '../src/lib/contracts';
import { WRAPPED_COPY, averageTopPercent, cappedTripSeconds, classTotals, isWrappedSeason, rankStudents, topPercent, wrappedCalendar, wrappedJoke, wrappedSeasonYear, wrappedTier } from '../src/lib/wrapped';
import { wrappedPreviewDate } from '../src/lib/wrapped-preview';

test('each trip is capped at 30 minutes and malformed negative trips count as zero',()=>{
 assert.equal(cappedTripSeconds('2026-03-02T15:00:00Z','2026-03-02T15:12:00Z'),720);
 assert.equal(cappedTripSeconds('2026-03-02T15:00:00Z','2026-03-02T18:00:00Z'),1800);
 assert.equal(cappedTripSeconds('2026-03-02T15:00:00Z','2026-03-02T14:00:00Z'),0);
});
test('Top % ranks more minutes higher, ties share the better rank, rounds up with a 1% minimum',()=>{
 assert.equal(topPercent(40,[40,20,40,0]),25);
 assert.equal(topPercent(20,[40,20,40,0]),75);
 assert.equal(topPercent(0,[40,20,40,0]),100);
 assert.equal(topPercent(0,[0,0,0]),100,'a class with no trips still gives everyone Top 100%');
 assert.equal(topPercent(9,[9,1,1]),34,'1 ÷ 3 rounds up');
 assert.equal(topPercent(500,Array.from({length:250},(_,i)=>i===0?500:i)),1,'minimum Top 1%');
 assert.equal(topPercent(12,[12]),100,'a single-student class is rank 1 of 1');
});
test('multi-class Top % is the plain average, rounded up, minimum 1%',()=>{
 assert.equal(averageTopPercent([25,100]),63);
 assert.equal(averageTopPercent([10,30]),20);
 assert.equal(averageTopPercent([1,1]),1);
 assert.equal(averageTopPercent([]),100);
});
test('joke tiers switch at 10/11, 25/26, 50/51, 75/76 and zero minutes uses its own line',()=>{
 const cases:[number,string][]=[[1,'top10'],[10,'top10'],[11,'top25'],[25,'top25'],[26,'top50'],[50,'top50'],[51,'top75'],[75,'top75'],[76,'top100'],[100,'top100']];
 for(const [top,tier] of cases)assert.equal(wrappedTier(5,top),tier,`Top ${top}%`);
 assert.equal(wrappedTier(0,100),'zero');
 assert.equal(wrappedJoke('water',{minutes:0,topPercent:100}),WRAPPED_COPY.jokes.water.zero);
 assert.equal(wrappedJoke('combined',{minutes:90,topPercent:3}),WRAPPED_COPY.jokes.combined.top10);
 assert.equal(WRAPPED_COPY.headline.restroom(42),'42 minutes in the restroom.');
 assert.equal(WRAPPED_COPY.teacherTotals(125).detail,'That\u2019s 2.1 hours of \u2018can I go real quick?\u2019');
});
test('December and the calendar year follow each class time zone',()=>{
 const newYearsEveUtc=new Date('2027-01-01T03:00:00Z'); // 9 PM Dec 31 in Chicago, 7 PM in Los Angeles
 assert.equal(isWrappedSeason(newYearsEveUtc,'America/Chicago'),true);
 assert.equal(isWrappedSeason(newYearsEveUtc,'America/New_York'),true);
 assert.equal(isWrappedSeason(new Date('2028-01-01T06:00:00Z'),'America/New_York'),false);
 assert.equal(isWrappedSeason(new Date('2026-12-01T04:30:00Z'),'America/New_York'),false,'still Nov 30 in New York');
 assert.deepEqual(wrappedCalendar(new Date('2026-12-01T05:30:00Z'),'America/New_York'),{year:2026,month:12});
 const totals=classTotals([{id:'bio',timeZone:'America/Chicago'}],[{studentId:'s',classroomId:'bio'}],[
  {studentId:'s',classroomId:'bio',purpose:'water',leftAt:'2026-01-01T05:30:00Z',returnedAt:'2026-01-01T05:40:00Z'}, // Dec 31 2025 in Chicago
  {studentId:'s',classroomId:'bio',purpose:'water',leftAt:'2026-01-01T06:30:00Z',returnedAt:'2026-01-01T06:45:00Z'}, // Jan 1 2026 in Chicago
  {studentId:'s',classroomId:'bio',purpose:null,leftAt:'2026-05-01T15:00:00Z',returnedAt:'2026-05-01T15:04:00Z'}, // legacy, no purpose
  {studentId:'stranger',classroomId:'bio',purpose:'water',leftAt:'2026-05-01T15:00:00Z',returnedAt:'2026-05-01T15:20:00Z'},
 ],2026);
 assert.deepEqual(totals.get('bio')?.get('s'),{restroom:0,water:15,combined:19});
 assert.equal(totals.get('bio')?.has('stranger'),false);
});
test('2026 Wrapped also runs through January 2027; every other year is December only',()=>{
 assert.equal(wrappedSeasonYear(new Date('2026-12-15T18:00:00Z'),'America/Chicago'),2026);
 assert.equal(wrappedSeasonYear(new Date('2027-01-01T06:30:00Z'),'America/Chicago'),2026,'Jan 1 2027 in Chicago');
 assert.equal(wrappedSeasonYear(new Date('2027-01-31T23:00:00Z'),'America/Chicago'),2026,'Jan 31 2027 in Chicago');
 assert.equal(wrappedSeasonYear(new Date('2027-02-01T06:30:00Z'),'America/Chicago'),null,'Feb 1 2027 in Chicago');
 assert.equal(wrappedSeasonYear(new Date('2027-02-01T05:30:00Z'),'America/Chicago'),2026,'still Jan 31 in Chicago');
 assert.equal(wrappedSeasonYear(new Date('2026-01-15T18:00:00Z'),'America/Chicago'),null,'January 2026 is not an exception');
 assert.equal(wrappedSeasonYear(new Date('2027-12-15T18:00:00Z'),'America/Chicago'),2027);
 assert.equal(wrappedSeasonYear(new Date('2028-01-15T18:00:00Z'),'America/Chicago'),null,'January 2028 is not an exception');
 assert.equal(wrappedSeasonYear(new Date('2027-11-30T18:00:00Z'),'America/Chicago'),null);
});
test('teacher ranking sorts by minutes, ties share rank',()=>{
 assert.deepEqual(rankStudents([{studentId:'a',name:'Ava',minutes:10},{studentId:'b',name:'Ben',minutes:30},{studentId:'c',name:'Cy',minutes:30},{studentId:'d',name:'Dee',minutes:0}]).map(r=>[r.rank,r.name]),[[1,'Ben'],[1,'Cy'],[3,'Ava'],[4,'Dee']]);
});
test('the December preview override is development-only',()=>{
 const iso='2026-12-15T17:00:00Z';
 assert.equal(wrappedPreviewDate({NODE_ENV:'development'},true,iso)?.toISOString(),'2026-12-15T17:00:00.000Z');
 assert.equal(wrappedPreviewDate({NODE_ENV:'development',WATERCYCLE_WRAPPED_PREVIEW:iso},true)?.toISOString(),'2026-12-15T17:00:00.000Z');
 assert.equal(wrappedPreviewDate({NODE_ENV:'production'},true,iso),undefined);
 assert.equal(wrappedPreviewDate({NODE_ENV:'development',VERCEL:'1'},true,iso),undefined);
 assert.equal(wrappedPreviewDate({NODE_ENV:'development'},false,iso),undefined,'managed databases never honor it');
 assert.equal(wrappedPreviewDate({NODE_ENV:'development'},true,'not-a-date'),undefined);
});

describe('Your breaks, Wrapped with a database',{concurrency:false},()=>{
 const december=new Date('2026-12-15T18:00:00Z'), july=new Date('2026-07-06T16:00:00Z');
 let db:Database, app:WaterCycle, teacher:User, otherTeacher:User;
 const students:Record<string,User>={};
 let bio:string, chem:string;
 async function person(role:'teacher'|'student',first:string):Promise<User>{
  const {rows:[row]}=await db.query(`INSERT INTO users(id,role,first_name,last_name,username,password_hash,account_status,tutorial_completed) VALUES($1,$2,$3,'Learner',$4,$5,'active',TRUE) RETURNING *`,[randomUUID(),role,first,`${first.toLowerCase()}${randomUUID().slice(0,6)}`,await hashPassword('Wrapped-test-2026!')]);
  return userFrom(row);
 }
 async function enroll(student:User,classroomId:string,status='approved'){await db.query('INSERT INTO enrollments(id,student_id,classroom_id,active,status) VALUES($1,$2,$3,TRUE,$4)',[randomUUID(),student.id,classroomId,status]);}
 async function trip(student:User,classroomId:string,purpose:string|null,leftAt:string,minutes:number,status='returned'){
  const left=new Date(leftAt);await db.query('INSERT INTO visits(id,classroom_id,student_id,status,purpose,requested_at,left_at,returned_at) VALUES($1,$2,$3,$4,$5,$6,$6,$7)',[randomUUID(),classroomId,student.id,status,purpose,left.toISOString(),new Date(left.getTime()+minutes*60000).toISOString()]);
 }
 before(async()=>{
  db=await createDatabase({directory:'memory://',bootstrapAdmin:false});app=new WaterCycle(db);
  teacher=await person('teacher','Teach');otherTeacher=await person('teacher','Other');
  bio=(await app.createClass(teacher,{name:'Biology',code:'BIO01',timeZone:'America/Chicago',startTime:'08:00',endTime:'15:00'})).id;
  chem=(await app.createClass(teacher,{name:'Chemistry',code:'CHM01',timeZone:'America/New_York',startTime:'08:00',endTime:'15:00'})).id;
  for(const name of ['Ava','Ben','Cy','Dee','Eli','Pat','Rex'])students[name]=await person('student',name);
  for(const name of ['Ava','Ben','Cy','Dee'])await enroll(students[name],bio);
  await enroll(students.Pat,bio,'pending');await enroll(students.Rex,bio,'deactivated');
  await enroll(students.Ava,chem);await enroll(students.Eli,chem);
  const {Ava,Ben,Cy,Dee,Eli,Pat,Rex}=students;
  // Biology (Chicago). Ava: restroom 45→30 + 10 = 40, water 5 → combined 45
  await trip(Ava,bio,'restroom','2026-03-02T15:00:00Z',45);await trip(Ava,bio,'restroom','2026-04-02T15:00:00Z',10);await trip(Ava,bio,'water','2026-04-03T15:00:00Z',5);
  // Ben: restroom 20, water 15 (a 10-minute trip on Dec 31 2025 Chicago time does not count)
  await trip(Ben,bio,'restroom','2026-05-02T15:00:00Z',20);await trip(Ben,bio,'water','2026-01-01T05:30:00Z',10);await trip(Ben,bio,'water','2026-01-01T06:30:00Z',15);
  // Cy: restroom 25 + 15 = 40 (ties Ava), no water
  await trip(Cy,bio,'restroom','2026-06-02T15:00:00Z',25);await trip(Cy,bio,'restroom','2026-09-02T15:00:00Z',15);
  // Dee: only a cancelled request
  await trip(Dee,bio,'restroom','2026-09-03T15:00:00Z',12,'cancelled');
  // Pending and deactivated enrollments are excluded from comparisons and rankings
  await trip(Pat,bio,'restroom','2026-09-03T15:00:00Z',30);await trip(Rex,bio,'restroom','2026-09-03T15:00:00Z',30);
  // Chemistry (New York). Ava water 50→30; Eli restroom 5 + water 10
  await trip(Ava,chem,'water','2026-10-02T15:00:00Z',50);await trip(Eli,chem,'restroom','2026-10-02T15:00:00Z',5);await trip(Eli,chem,'water','2026-10-03T15:00:00Z',10);
 });
 after(async()=>{await db?.close();});

 it('is unavailable outside December',async()=>{
  assert.deepEqual(await app.studentWrapped(students.Ava,july),{available:false});
  assert.deepEqual(await app.teacherWrapped(teacher,july),{available:false});
  await assert.rejects(()=>app.dismissWrapped(students.Ava,july),(error:unknown)=>error instanceof AppError&&error.status===409);
 });
 it('sums minutes across classes and averages per-class Top % for a student',async()=>{
  const ava=await app.studentWrapped(students.Ava,december) as StudentWrapped;
  assert.equal(ava.available,true);assert.equal(ava.year,2026);
  assert.deepEqual(ava.restroom,{minutes:40,topPercent:63}); // Bio Top 25% (tied #1 of 4), Chem 0 min → 100%
  assert.deepEqual(ava.water,{minutes:35,topPercent:50});    // Bio #2 of 4 → 50%, Chem #1 of 2 → 50%
  assert.deepEqual(ava.combined,{minutes:75,topPercent:38}); // Bio 25%, Chem 50%
  assert.deepEqual(Object.keys(ava).sort(),['available','combined','restroom','water','year'],'no classmate data is returned');
  const ben=await app.studentWrapped(students.Ben,december) as StudentWrapped;
  assert.deepEqual(ben.water,{minutes:15,topPercent:25});
  assert.deepEqual(ben.combined,{minutes:35,topPercent:75});
  const dee=await app.studentWrapped(students.Dee,december) as StudentWrapped;
  assert.deepEqual([dee.restroom,dee.water,dee.combined],[{minutes:0,topPercent:100},{minutes:0,topPercent:100},{minutes:0,topPercent:100}]);
 });
 it('gives pending or deactivated students no Wrapped',async()=>{
  assert.deepEqual(await app.studentWrapped(students.Pat,december),{available:false});
  assert.deepEqual(await app.studentWrapped(students.Rex,december),{available:false});
 });
 it('shows teachers class totals and a combined-minutes ranking for their own classes only',async()=>{
  const wrapped=await app.teacherWrapped(teacher,december) as TeacherWrapped;
  const biology=wrapped.classes.find(c=>c.classroomId===bio)!;
  assert.deepEqual([biology.restroomMinutes,biology.waterMinutes,biology.combinedMinutes],[100,20,120]);
  assert.deepEqual(biology.ranking.map(r=>[r.rank,r.name,r.minutes]),[[1,'Ava Learner',45],[2,'Cy Learner',40],[3,'Ben Learner',35],[4,'Dee Learner',0]]);
  const chemistry=wrapped.classes.find(c=>c.classroomId===chem)!;
  assert.deepEqual(chemistry.ranking.map(r=>[r.rank,r.name,r.minutes]),[[1,'Ava Learner',30],[2,'Eli Learner',15]]);
  assert.deepEqual(await app.teacherWrapped(otherTeacher,december),{available:false},'no classes → no Wrapped');
  await assert.rejects(()=>app.teacherWrapped(students.Ava,december),(error:unknown)=>error instanceof AppError&&error.status===403);
  await assert.rejects(()=>app.studentWrapped(teacher,december),(error:unknown)=>error instanceof AppError&&error.status===403);
 });
 it('includes co-taught classes for co-teachers',async()=>{
  await app.addCoTeacher(teacher,chem,(await db.query('SELECT username FROM users WHERE id=$1',[otherTeacher.id])).rows[0].username as string);
  const wrapped=await app.teacherWrapped(otherTeacher,december) as TeacherWrapped;
  assert.deepEqual(wrapped.classes.map(c=>c.name),['Chemistry']);
 });
 it('shows the 2026 Wrapped through January 2027, then nothing until December 2027',async()=>{
  const december2026=await app.studentWrapped(students.Ben,december) as StudentWrapped;
  const january=await app.studentWrapped(students.Ben,new Date('2027-01-20T18:00:00Z')) as StudentWrapped;
  assert.equal(january.year,2026);
  assert.deepEqual(january,december2026,'January shows the same 2026 numbers');
  assert.equal(((await app.teacherWrapped(teacher,new Date('2027-01-20T18:00:00Z'))) as TeacherWrapped).year,2026);
  assert.deepEqual(await app.studentWrapped(students.Ben,new Date('2027-02-10T18:00:00Z')),{available:false});
  assert.deepEqual(await app.studentWrapped(students.Ben,new Date('2028-01-20T18:00:00Z')),{available:false});
  const december2027=await app.studentWrapped(students.Ben,new Date('2027-12-10T18:00:00Z')) as StudentWrapped;
  assert.equal(december2027.year,2027);
  assert.deepEqual(december2027.combined,{minutes:0,topPercent:100},'2027 counts only 2027 trips');
 });
 it('dismissal is permanent for the year, per user, and returns next December',async()=>{
  await app.dismissWrapped(students.Ava,december);
  await app.dismissWrapped(students.Ava,december); // idempotent
  assert.deepEqual(await app.studentWrapped(students.Ava,december),{available:false});
  assert.deepEqual(await app.studentWrapped(students.Ava,new Date('2027-01-20T18:00:00Z')),{available:false},'a December dismissal also hides it in January');
  assert.equal((await app.studentWrapped(students.Ben,december)).available,true,'other students are unaffected');
  assert.equal((await app.studentWrapped(students.Ava,new Date('2027-12-10T18:00:00Z'))).available,true);
  await app.dismissWrapped(teacher,december);
  assert.deepEqual(await app.teacherWrapped(teacher,december),{available:false});
 });
});
