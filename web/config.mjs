// These are editable grocery examples, not cooking or nutrition instructions.
// Quantities are per portion in grams, millilitres or individual items.
export const presets = [
  {id:'rice', name:'Egg & rice bowls', portions:5, ingredients:[
    ['v1458869937', 75], ['v1353834290', 2], ['v1353834324', 150]
  ]},
  {id:'pasta', name:'Tomato & lentil pasta', portions:4, ingredients:[
    ['v1353834327', 85], ['v1353834344', 45], ['v1353834341', 180], ['v1353834304', 35]
  ]},
  {id:'breakfast', name:'Fruit & yogurt parfaits', portions:3, ingredients:[
    ['v1353834289', 125], ['v1353834294', 120], ['v1353834328', 45], ['v1458869905', 15]
  ]},
  {id:'potato', name:'Loaded baked potatoes', portions:6, ingredients:[
    ['v1353834316', 250], ['v1353834340', 130], ['v1353834288', 35], ['v1353834322', 80]
  ]},
  {id:'custom', name:'Start from scratch', portions:2, ingredients:[]}
];
export const defaults = {area:'CA', compareYear:2020, budget:'50', maxPortions:999, maxInput:99999.99};
export const source = 'https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810024501';
export const feed = '/priceatlas/snapshot.json';
export const countSizes = {'Eggs, 1 dozen':12, 'Tea (20 bags)':20};
export const excluded = ['Deodorant','Laundry detergent','Shampoo','Toothpaste','Infant formula','Baby food'];
