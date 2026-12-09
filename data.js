(function () {
  "use strict";

  window.WORKOUT_SESSIONS = {
    torso: {
      shortName: "Torso",
      exercises: [
        { id: "shoulder-press", name: "Shoulder press con manubri", sets: 1 },
        { id: "lateral-raises", name: "Alzate laterali con manubri", sets: 2 },
        { id: "chest-fly-machine", name: "Croci petto al macchinario", sets: 2 },
        { id: "lat-pulldown", name: "Lat pulldown", sets: 2 },
        { id: "smith-incline-press", name: "Spinte su panca inclinata alla Smith", sets: 1 },
        { id: "close-grip-supinated-row", name: "Row al cavo presa stretta con presa supina", sets: 2 },
        { id: "high-row-machine", name: "Row schiena alta al macchinario", sets: 2 }
      ]
    },
    limbs: {
      shortName: "Limbs",
      exercises: [
        { id: "vulken-pushdown", name: "Pushdown con vulken", sets: 2 },
        { id: "cable-curl", name: "Curl ai cavi", sets: 2 },
        { id: "squat", name: "Squat", sets: 1 },
        { id: "leg-extension", name: "Leg extension", sets: 2 },
        { id: "romanian-deadlift", name: "Stacchi rumeni", sets: 2 }
      ]
    }
  };
}());
