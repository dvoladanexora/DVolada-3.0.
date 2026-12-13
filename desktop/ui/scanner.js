'use strict';
window.BarcodeDetector=class {
 constructor(){this.canvas=document.createElement('canvas');this.reader=new ZXing.MultiFormatReader();}
 static async getSupportedFormats(){return ['qr_code','ean_13','ean_8','code_128','code_39','upc_a','upc_e','itf','data_matrix'];}
 async detect(source){const w=source.videoWidth||source.naturalWidth||source.width,h=source.videoHeight||source.naturalHeight||source.height;if(!w||!h)return [];const scale=Math.min(1,1400/Math.max(w,h));this.canvas.width=Math.round(w*scale);this.canvas.height=Math.round(h*scale);this.canvas.getContext('2d',{willReadFrequently:true}).drawImage(source,0,0,this.canvas.width,this.canvas.height);try{const bitmap=new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.HTMLCanvasElementLuminanceSource(this.canvas)));const result=this.reader.decode(bitmap);return result?[{rawValue:result.getText()}]:[];}catch{return [];}finally{this.reader.reset();}}
};
