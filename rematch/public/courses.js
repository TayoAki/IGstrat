const RUN = 'Run 1 km';
export const COURSES = {
  full: { label: 'Full: 8 x 1 km and 8 stations', legs: [RUN, 'SkiErg 1,000 m', RUN, 'Sled push 50 m', RUN, 'Sled pull 50 m', RUN, 'Burpee broad jumps 80 m', RUN, 'Row 1,000 m', RUN, 'Farmers carry 200 m', RUN, 'Sandbag lunges 100 m', RUN, '100 wall balls'] },
  half: { label: 'Half: every distance cut in two', legs: ['Run 500 m', 'SkiErg 500 m', 'Run 500 m', 'Sled push 25 m', 'Run 500 m', 'Sled pull 25 m', 'Run 500 m', 'Burpee broad jumps 40 m', 'Run 500 m', 'Row 500 m', 'Run 500 m', 'Farmers carry 100 m', 'Run 500 m', 'Sandbag lunges 50 m', 'Run 500 m', '50 wall balls'] },
  park: { label: 'Park: no equipment', legs: ['Run 400 m', '20 burpees', 'Run 400 m', '40 lunges', 'Run 400 m', '30 squats', 'Run 400 m', '20 push-ups'] },
};
