const RUN = 'Run 1 km';
export const COURSES = {
  full: { kind: 'fitness', label: 'Full: 8 x 1 km and 8 stations', legs: [RUN, 'SkiErg 1,000 m', RUN, 'Sled push 50 m', RUN, 'Sled pull 50 m', RUN, 'Burpee broad jumps 80 m', RUN, 'Row 1,000 m', RUN, 'Farmers carry 200 m', RUN, 'Sandbag lunges 100 m', RUN, '100 wall balls'] },
  half: { kind: 'fitness', label: 'Half: every distance cut in two', legs: ['Run 500 m', 'SkiErg 500 m', 'Run 500 m', 'Sled push 25 m', 'Run 500 m', 'Sled pull 25 m', 'Run 500 m', 'Burpee broad jumps 40 m', 'Run 500 m', 'Row 500 m', 'Run 500 m', 'Farmers carry 100 m', 'Run 500 m', 'Sandbag lunges 50 m', 'Run 500 m', '50 wall balls'] },
  park: { kind: 'fitness', label: 'Park: no equipment', legs: ['Run 400 m', '20 burpees', 'Run 400 m', '40 lunges', 'Run 400 m', '30 squats', 'Run 400 m', '20 push-ups'] },
  mud: { kind: 'mud', label: 'Park: no equipment', legs: ['Run 400 m', 'Bear crawl 20 m', 'Run 400 m', 'Climb over 5 benches or logs', 'Run 400 m', 'Crab walk 20 m', 'Run 400 m', 'Bucket or sandbag carry 100 m', 'Run 400 m'] },
  mudfull: { kind: 'mud', label: 'Full: walls, ropes and mud', legs: ['Run 800 m', 'Wall climb', 'Run 800 m', 'Mud crawl 20 m', 'Run 800 m', 'Sandbag carry 200 m', 'Run 800 m', 'Rope pull 20 m', 'Run 800 m', 'Monkey bars', 'Run 800 m'] },
  mini: { kind: 'tri', label: 'Mini: swim 200 m, bike 10 km, run 2.5 km', legs: ['Swim 200 m', 'Bike 10 km', 'Run 2.5 km'] },
  sprint: { kind: 'tri', label: 'Sprint: swim 750 m, bike 20 km, run 5 km', legs: ['Swim 750 m', 'Bike 20 km', 'Run 5 km'] },
  dua: { kind: 'tri', label: 'No swim: run 2.5 km, bike 10 km, run 2.5 km', legs: ['Run 2.5 km', 'Bike 10 km', 'Run 2.5 km'] },
};
export const coursesFor = (kind) => Object.entries(COURSES).filter(([, c]) => c.kind === kind);
