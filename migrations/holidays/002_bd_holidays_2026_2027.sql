-- ─────────────────────────────────────────────────────────────────────────────
-- Holidays · 002 — Bangladesh government holidays, 2026 and 2027 (applied 2026-12-12)
--
-- Every day government offices are closed: general and executive-order
-- holidays. 2026 includes the revisions made during the year (Eid-ul-Fitr
-- 17–23 Mar, Eid-ul-Azha 25–31 May, Durga Puja 20–22 Oct, 7 Nov added);
-- 2027 is the list the cabinet approved on 2 Nov 2026. Moon-dependent dates
-- are noted and may move by a day — correct them in Settings when announced.
-- Not included: Chaitra Sankranti (13 Apr 2027, hill districts only) and
-- weekly Fridays/Saturdays. Office days declared on a weekend (Sat 23 & Sun 24
-- May, Sat 17 Oct 2026) are noted only.
-- holiday_rate = false: marked for commission and reports; guest prices unchanged.
-- Sources: The Daily Star, Prothom Alo, TBS (see the commit message).
-- ─────────────────────────────────────────────────────────────────────────────
insert into holiday_dates (date, label, kind, holiday_rate, note) values
('2026-02-04','Shab-e-Barat','executive',false,'Moon sighting'),
('2026-02-21','Shaheed Day / International Mother Language Day','general',false,null),
('2026-03-17','Shab-e-Qadr','executive',false,'Moon sighting'),
('2026-03-18','Eid-ul-Fitr holiday (added 5 Mar 2026)','executive',false,'Added by cabinet 5 Mar 2026'),
('2026-03-19','Eid-ul-Fitr holiday','executive',false,null),
('2026-03-20','Jumatul Bida / Eid-ul-Fitr holiday','general',false,null),
('2026-03-21','Eid-ul-Fitr','general',false,'Moon sighting'),
('2026-03-22','Eid-ul-Fitr holiday','executive',false,null),
('2026-03-23','Eid-ul-Fitr holiday','executive',false,null),
('2026-03-26','Independence and National Day','general',false,null),
('2026-04-14','Pahela Baishakh (Bangla New Year)','executive',false,null),
('2026-05-01','May Day / Buddha Purnima','general',false,null),
('2026-05-25','Eid-ul-Azha holiday (added)','executive',false,'7-day Eid-ul-Azha holiday announced 8 May 2026'),
('2026-05-26','Eid-ul-Azha holiday','executive',false,null),
('2026-05-27','Eid-ul-Azha holiday','executive',false,null),
('2026-05-28','Eid-ul-Azha','general',false,'Moon sighting'),
('2026-05-29','Eid-ul-Azha holiday','executive',false,null),
('2026-05-30','Eid-ul-Azha holiday','executive',false,null),
('2026-05-31','Eid-ul-Azha holiday','executive',false,null),
('2026-06-26','Ashura','executive',false,'Moon sighting'),
('2026-08-05','July Mass Uprising Day','general',false,null),
('2026-08-26','Eid-e-Miladunnabi','general',false,'Moon sighting'),
('2026-09-04','Janmashtami','general',false,null),
('2026-10-20','Durga Puja (Maha Nabami)','executive',false,null),
('2026-10-21','Durga Puja (Bijoya Dashami)','general',false,null),
('2026-10-22','Durga Puja holiday (added 5 Oct 2026)','executive',false,'Sat 17 Oct made an office day'),
('2026-11-07','National Revolution and Solidarity Day','general',false,'Declared a public holiday 5 Oct 2026'),
('2026-12-16','Victory Day','general',false,null),
('2026-12-25','Christmas Day','general',false,null),
('2027-01-24','Shab-e-Barat','executive',false,'Moon sighting'),
('2027-02-21','International Mother Language Day','general',false,null),
('2027-03-05','Jumatul Bida','general',false,'Moon sighting'),
('2027-03-07','Shab-e-Qadr','executive',false,'Moon sighting'),
('2027-03-08','Eid-ul-Fitr holiday','executive',false,'Moon sighting'),
('2027-03-09','Eid-ul-Fitr holiday','executive',false,'Moon sighting'),
('2027-03-10','Eid-ul-Fitr','general',false,'Moon sighting'),
('2027-03-11','Eid-ul-Fitr holiday','executive',false,'Moon sighting'),
('2027-03-12','Eid-ul-Fitr holiday','executive',false,'Moon sighting'),
('2027-03-26','Independence and National Day','general',false,null),
('2027-04-14','Pahela Baishakh (Bangla New Year)','executive',false,null),
('2027-05-01','May Day','general',false,null),
('2027-05-15','Eid-ul-Azha holiday','executive',false,'Moon sighting'),
('2027-05-16','Eid-ul-Azha holiday','executive',false,'Moon sighting'),
('2027-05-17','Eid-ul-Azha','general',false,'Moon sighting'),
('2027-05-18','Eid-ul-Azha holiday','executive',false,'Moon sighting'),
('2027-05-19','Eid-ul-Azha holiday','executive',false,'Moon sighting'),
('2027-05-20','Buddha Purnima / Eid-ul-Azha holiday','general',false,'Moon sighting'),
('2027-06-16','Ashura','executive',false,'Moon sighting'),
('2027-08-05','July Mass Uprising Day','general',false,null),
('2027-08-15','Eid-e-Miladunnabi','general',false,'Moon sighting'),
('2027-08-25','Janmashtami','general',false,null),
('2027-10-09','Durga Puja (Maha Nabami)','executive',false,null),
('2027-10-10','Durga Puja (Bijoya Dashami)','general',false,null),
('2027-11-07','National Revolution and Solidarity Day','general',false,null),
('2027-12-16','Victory Day','general',false,null),
('2027-12-25','Christmas Day','general',false,null)
on conflict (date) do nothing;
