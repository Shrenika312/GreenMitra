public class demo{
    public static void main(String[] arg){
        int arr = {2, 3, 5, 6, 4};
        
        int fMax = Math.max(arr);
        for(int i = 0; i < arr.length; i++){
            if( fmax == arr[i]){
                arr[i] = 0;
            }
        }

        int sMax = Math.max(arr);
        System.out.println(sMax);
    }
}